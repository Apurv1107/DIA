"""Bug report submission endpoint with magic-byte attachment validation & email delivery."""

import asyncio
import base64
import html
import json
import logging
import re
import secrets
import smtplib
from datetime import datetime, timezone
from email.message import EmailMessage
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import httpx
from fastapi import APIRouter, File, Form, HTTPException, Request, UploadFile, status
from sqlalchemy import text

from app.core.config import settings
from app.core.rate_limit import limiter
from app.database.session import engine

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/feedback", tags=["feedback"])

MAX_ATTACHMENTS = 3
MAX_FILE_BYTES = 5 * 1024 * 1024
MAX_TOTAL_BYTES = 10 * 1024 * 1024

ALLOWED_EXT_MIME: Dict[str, Tuple[str, str, str]] = {
    ".jpg": ("image", "jpeg", "image/jpeg"),
    ".jpeg": ("image", "jpeg", "image/jpeg"),
    ".png": ("image", "png", "image/png"),
    ".svg": ("image", "svg+xml", "image/svg+xml"),
    ".pdf": ("application", "pdf", "application/pdf"),
}

_SVG_UNSAFE_RE = re.compile(
    r"(<script\b|javascript:|<foreignobject\b|\bon[a-z]+\s*=)",
    re.IGNORECASE,
)


def ensure_bug_reports_table(db_engine=engine) -> None:
    """Idempotently create the bug_reports persistence table if DB is configured."""
    if db_engine is None:
        return
    ddl = """
    CREATE TABLE IF NOT EXISTS bug_reports (
        id TEXT PRIMARY KEY,
        reporter_email TEXT,
        reporter_name TEXT,
        title TEXT NOT NULL,
        category TEXT NOT NULL,
        severity TEXT NOT NULL,
        page_url TEXT,
        steps_to_reproduce TEXT NOT NULL,
        expected_behavior TEXT,
        actual_behavior TEXT,
        diagnostics_json TEXT,
        attachments_meta_json TEXT,
        email_delivered BOOLEAN NOT NULL DEFAULT FALSE,
        delivery_channel TEXT NOT NULL DEFAULT 'stored_in_db',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
    """
    try:
        with db_engine.begin() as conn:
            conn.execute(text(ddl))
    except Exception as exc:
        logger.warning("Non-fatal bug_reports table check skipped: %s", exc)


def _sanitize_filename(raw_name: str, ext: str) -> str:
    stem = Path(raw_name or f"attachment{ext}").stem
    safe_stem = re.sub(r"[^A-Za-z0-9._-]", "_", stem).strip("._-") or "attachment"
    return f"{safe_stem[:64]}{ext}"


def _validate_attachment(filename: str, content_type: str, data: bytes) -> Dict[str, Any]:
    """Validate extension, size, magic bytes, and active-content safety for JPG/PNG/SVG/PDF."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_EXT_MIME:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Unsupported attachment format. Allowed types: JPG, PNG, SVG, PDF.",
        )
    if not data:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Attachment '{filename}' is empty.",
        )
    if len(data) > MAX_FILE_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Attachment '{filename}' exceeds the 5 MB per-file limit.",
        )

    if ext in (".jpg", ".jpeg"):
        if not data.startswith(b"\xff\xd8\xff"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{filename}' does not match valid JPEG magic bytes.",
            )
    elif ext == ".png":
        if not data.startswith(b"\x89PNG\r\n\x1a\n"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{filename}' does not match valid PNG magic bytes.",
            )
    elif ext == ".pdf":
        if not data.startswith(b"%PDF-"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{filename}' does not match valid PDF signature.",
            )
    elif ext == ".svg":
        try:
            text_svg = data.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"SVG file '{filename}' must be valid UTF-8 text.",
            ) from exc
        if "<svg" not in text_svg.lower():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"File '{filename}' does not contain a valid <svg> root element.",
            )
        if _SVG_UNSAFE_RE.search(text_svg):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"SVG file '{filename}' contains disallowed active scripting elements.",
            )

    maintype, subtype, mime = ALLOWED_EXT_MIME[ext]
    return {
        "filename": _sanitize_filename(filename, ext),
        "maintype": maintype,
        "subtype": subtype,
        "mime": mime,
        "size_bytes": len(data),
        "data": data,
    }


def _render_email_bodies(report: Dict[str, Any]) -> Tuple[str, str]:
    att_lines = (
        "\n".join(
            f"- {a['filename']} ({a['mime']}, {a['size_bytes']} bytes)"
            for a in report["attachments"]
        )
        or "None"
    )
    plain = (
        f"DIA Bug Report [{report['id']}]\n"
        f"Severity: {report['severity'].upper()} | Category: {report['category']}\n"
        f"Reporter: {report['reporter_name'] or 'Anonymous'} <{report['reporter_email'] or 'no-reply'}>\n"
        f"Page URL: {report['page_url'] or 'N/A'}\n"
        f"Submitted At (UTC): {report['created_at']}\n\n"
        f"Title:\n{report['title']}\n\n"
        f"Steps to Reproduce:\n{report['steps_to_reproduce']}\n\n"
        f"Expected Behavior:\n{report['expected_behavior'] or 'N/A'}\n\n"
        f"Actual Behavior:\n{report['actual_behavior'] or 'N/A'}\n\n"
        f"Diagnostics:\n{report['diagnostics'] or 'None'}\n\n"
        f"Attachments ({len(report['attachments'])}):\n{att_lines}\n"
    )

    esc = html.escape
    html_body = f"""
    <div style="font-family:Inter,Arial,sans-serif;max-width:680px;margin:0 auto;color:#141210;border:1px solid #e5e7eb;border-radius:12px;overflow:hidden;">
      <div style="background:#111117;color:#f4f4f5;padding:16px 20px;">
        <div style="font-size:12px;color:#fb923c;font-weight:700;letter-spacing:0.06em;">DIA BUG REPORT · {esc(report['id'])}</div>
        <h2 style="margin:6px 0 0;font-size:18px;">{esc(report['title'])}</h2>
      </div>
      <div style="padding:18px 20px;background:#ffffff;font-size:13px;line-height:1.55;">
        <p style="margin:0 0 12px;">
          <strong>Severity:</strong> {esc(report['severity'].upper())} &nbsp;|&nbsp;
          <strong>Category:</strong> {esc(report['category'])} &nbsp;|&nbsp;
          <strong>Reporter:</strong> {esc(report['reporter_name'] or 'Anonymous')} ({esc(report['reporter_email'] or 'not provided')})<br/>
          <strong>Page URL:</strong> {esc(report['page_url'] or 'N/A')}<br/>
          <strong>Submitted UTC:</strong> {esc(report['created_at'])}
        </p>
        <h3 style="margin:14px 0 4px;font-size:13px;color:#ea580c;">Steps to Reproduce</h3>
        <pre style="white-space:pre-wrap;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">{esc(report['steps_to_reproduce'])}</pre>
        <h3 style="margin:14px 0 4px;font-size:13px;color:#ea580c;">Expected Behavior</h3>
        <pre style="white-space:pre-wrap;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">{esc(report['expected_behavior'] or 'N/A')}</pre>
        <h3 style="margin:14px 0 4px;font-size:13px;color:#ea580c;">Actual Behavior</h3>
        <pre style="white-space:pre-wrap;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;">{esc(report['actual_behavior'] or 'N/A')}</pre>
        <h3 style="margin:14px 0 4px;font-size:13px;color:#ea580c;">Client Diagnostics</h3>
        <pre style="white-space:pre-wrap;background:#f8fafc;padding:10px;border-radius:8px;border:1px solid #e2e8f0;font-size:11px;">{esc(report['diagnostics'] or 'None')}</pre>
        <h3 style="margin:14px 0 4px;font-size:13px;color:#ea580c;">Attachments ({len(report['attachments'])})</h3>
        <p style="margin:0;">{esc(', '.join(a['filename'] for a in report['attachments']) or 'None')}</p>
      </div>
    </div>
    """
    return plain, html_body


def _send_via_smtp_sync(report: Dict[str, Any], plain: str, html_body: str) -> None:
    msg = EmailMessage()
    msg["Subject"] = f"[DIA Bug][{report['severity'].upper()}] {report['title']} ({report['id']})"
    msg["From"] = settings.SMTP_USER.strip()
    msg["To"] = settings.BUG_REPORT_TO_EMAIL.strip()
    if report["reporter_email"]:
        msg["Reply-To"] = report["reporter_email"]

    msg.set_content(plain)
    msg.add_alternative(html_body, subtype="html")

    for att in report["attachments"]:
        msg.add_attachment(
            att["data"],
            maintype=att["maintype"],
            subtype=att["subtype"],
            filename=att["filename"],
        )

    host = settings.SMTP_HOST.strip() or "smtp.gmail.com"
    port = int(settings.SMTP_PORT or 587)
    user = settings.SMTP_USER.strip()
    password = settings.SMTP_PASSWORD.strip()

    if port == 465:
        with smtplib.SMTP_SSL(host, port, timeout=20) as server:
            server.login(user, password)
            server.send_message(msg)
    else:
        with smtplib.SMTP(host, port, timeout=20) as server:
            server.starttls()
            server.login(user, password)
            server.send_message(msg)


async def _send_bug_report_email(report: Dict[str, Any]) -> Tuple[bool, str]:
    """Deliver detailed bug report email + attachments via Resend HTTPS API or SMTP."""
    to_email = settings.BUG_REPORT_TO_EMAIL.strip()
    if not to_email:
        return False, "stored_in_db"

    plain, html_body = _render_email_bodies(report)

    resend_key = settings.RESEND_API_KEY.strip()
    if resend_key:
        payload: Dict[str, Any] = {
            "from": settings.BUG_REPORT_FROM_EMAIL.strip() or "DIA Bug Reports <onboarding@resend.dev>",
            "to": [to_email],
            "subject": f"[DIA Bug][{report['severity'].upper()}] {report['title']} ({report['id']})",
            "text": plain,
            "html": html_body,
        }
        if report["reporter_email"]:
            payload["reply_to"] = report["reporter_email"]
        if report["attachments"]:
            payload["attachments"] = [
                {
                    "filename": a["filename"],
                    "content": base64.b64encode(a["data"]).decode("ascii"),
                }
                for a in report["attachments"]
            ]
        try:
            async with httpx.AsyncClient(timeout=20) as client:
                res = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {resend_key}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
            if 200 <= res.status_code < 300:
                return True, "resend"
            logger.warning("Resend email delivery failed (%s): %s", res.status_code, res.text[:250])
        except Exception as exc:
            logger.warning("Resend delivery error for %s: %s", report["id"], exc)

    if settings.SMTP_USER.strip() and settings.SMTP_PASSWORD.strip():
        try:
            await asyncio.to_thread(_send_via_smtp_sync, report, plain, html_body)
            return True, "smtp"
        except Exception as exc:
            logger.warning("SMTP delivery error for %s: %s", report["id"], exc)

    return False, "stored_in_db"


@router.post("/bug-report", status_code=status.HTTP_201_CREATED)
@limiter.limit("5/5minutes")
async def submit_bug_report(
    request: Request,
    title: str = Form(..., min_length=3, max_length=160),
    steps_to_reproduce: str = Form(..., min_length=10, max_length=4000),
    category: str = Form("general", max_length=60),
    severity: str = Form("medium", max_length=24),
    expected_behavior: str = Form("", max_length=2000),
    actual_behavior: str = Form("", max_length=2000),
    page_url: str = Form("", max_length=500),
    reporter_name: str = Form("", max_length=120),
    reporter_email: str = Form("", max_length=200),
    diagnostics: str = Form("", max_length=2000),
    attachments: List[UploadFile] = File(default=[]),
) -> Dict[str, Any]:
    """Validate bug report form + JPG/PNG/SVG/PDF attachments, persist, and email inbox."""
    clean_title = title.strip()
    clean_steps = steps_to_reproduce.strip()
    if len(clean_title) < 3:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Bug title must be at least 3 characters.")
    if len(clean_steps) < 10:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Steps to reproduce must be at least 10 characters.")

    clean_email = reporter_email.strip()
    if clean_email and ("@" not in clean_email or "." not in clean_email.split("@")[-1]):
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail="Please enter a valid contact email or leave blank.")

    if len(attachments) > MAX_ATTACHMENTS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You can attach at most {MAX_ATTACHMENTS} files per bug report.",
        )

    validated_attachments: List[Dict[str, Any]] = []
    total_bytes = 0
    for up in attachments:
        if not up or not (up.filename or "").strip():
            continue
        raw_bytes = await up.read(MAX_FILE_BYTES + 1)
        if len(raw_bytes) > MAX_FILE_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Attachment '{up.filename}' exceeds the 5 MB per-file limit.",
            )
        total_bytes += len(raw_bytes)
        if total_bytes > MAX_TOTAL_BYTES:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Combined attachment size exceeds the 10 MB limit.",
            )
        validated_attachments.append(_validate_attachment(up.filename or "file", up.content_type or "", raw_bytes))

    report_id = f"BUG-{secrets.token_hex(4).upper()}"
    now_iso = datetime.now(timezone.utc).isoformat()
    report_obj: Dict[str, Any] = {
        "id": report_id,
        "title": clean_title,
        "category": category.strip() or "general",
        "severity": severity.strip().lower() or "medium",
        "steps_to_reproduce": clean_steps,
        "expected_behavior": expected_behavior.strip(),
        "actual_behavior": actual_behavior.strip(),
        "page_url": page_url.strip(),
        "reporter_name": reporter_name.strip(),
        "reporter_email": clean_email,
        "diagnostics": diagnostics.strip(),
        "attachments": validated_attachments,
        "created_at": now_iso,
    }

    email_sent, channel = await _send_bug_report_email(report_obj)

    if engine is not None:
        try:
            ensure_bug_reports_table(engine)
            att_meta = json.dumps(
                [
                    {"filename": a["filename"], "mime": a["mime"], "size_bytes": a["size_bytes"]}
                    for a in validated_attachments
                ]
            )
            with engine.begin() as conn:
                conn.execute(
                    text(
                        """
                        INSERT INTO bug_reports (
                            id, reporter_email, reporter_name, title, category, severity,
                            page_url, steps_to_reproduce, expected_behavior, actual_behavior,
                            diagnostics_json, attachments_meta_json, email_delivered, delivery_channel
                        ) VALUES (
                            :id, :reporter_email, :reporter_name, :title, :category, :severity,
                            :page_url, :steps_to_reproduce, :expected_behavior, :actual_behavior,
                            :diagnostics_json, :attachments_meta_json, :email_delivered, :delivery_channel
                        )
                        """
                    ),
                    {
                        "id": report_id,
                        "reporter_email": clean_email or None,
                        "reporter_name": report_obj["reporter_name"] or None,
                        "title": clean_title,
                        "category": report_obj["category"],
                        "severity": report_obj["severity"],
                        "page_url": report_obj["page_url"] or None,
                        "steps_to_reproduce": clean_steps,
                        "expected_behavior": report_obj["expected_behavior"] or None,
                        "actual_behavior": report_obj["actual_behavior"] or None,
                        "diagnostics_json": report_obj["diagnostics"] or None,
                        "attachments_meta_json": att_meta,
                        "email_delivered": email_sent,
                        "delivery_channel": channel,
                    },
                )
        except Exception as exc:
            logger.warning("Non-fatal DB persistence error for bug report %s: %s", report_id, exc)

    return {
        "report_id": report_id,
        "status": "received",
        "email_delivered": email_sent,
        "delivery_channel": channel,
        "attachment_count": len(validated_attachments),
        "message": (
            f"Report {report_id} sent directly to the developer inbox with {len(validated_attachments)} attachment(s)."
            if email_sent
            else f"Report {report_id} logged cleanly for developer review ({len(validated_attachments)} attachment(s) verified)."
        ),
    }
