export interface PublicProblemGuide {
  id: string
  title: string
  pattern: string
  difficulty: 'easy' | 'medium' | 'hard'
  summary: string
  constraints: string[]
  hints: [string, string, string, string, string]
  stages: Array<{
    approach_type: string
    description: string
    algorithm_steps: string[]
    python_code: string
    cpp_code: string
    rust_code?: string
    time_complexity: string
    space_complexity: string
    correctness_notes: string
    trade_offs: string
  }>
}

export const PUBLIC_DSA_GUIDES: PublicProblemGuide[] = [
  {
    id: 'two-sum-hash',
    title: '1. Two Sum (Hash Complement Leap)',
    pattern: 'Hash Map Complement',
    difficulty: 'easy',
    summary:
      'Given an array of integers nums and an integer target, return indices of the two numbers such that they add up to target.',
    constraints: ['2 <= nums.length <= 10^4', '-10^9 <= nums[i], target <= 10^9'],
    hints: [
      'Notice checking every pair (i, j) repeats work because for a fixed nums[i], only ONE complement (target - nums[i]) can finish the pair.',
      'What data structure turns "does target - x exist earlier in the prefix?" into an O(1) average lookup?',
      'Store value -> index in a hash map while scanning left-to-right.',
      'Check `need = target - x` BEFORE inserting `nums[i]` so the same index is never reused twice.',
      'Single pass O(n) time, O(n) auxiliary space.',
    ],
    stages: [
      {
        approach_type: 'brute_force',
        description: 'Check every pair (i, j) with i < j.',
        algorithm_steps: ['Outer loop i from 0..n-1', 'Inner loop j from i+1..n-1', 'Return [i, j] when sum == target'],
        time_complexity: 'O(n^2)',
        space_complexity: 'O(1)',
        correctness_notes: 'Guaranteed to inspect every unordered index pair.',
        trade_offs: 'Simple O(1) memory, but exceeds time budget when n > 10^4.',
        python_code: `def two_sum(nums: list[int], target: int) -> list[int]:
    n = len(nums)
    for i in range(n):
        for j in range(i + 1, n):
            if nums[i] + nums[j] == target:
                return [i, j]
    return []

print(two_sum([2, 7, 11, 15], 9))`,
        cpp_code: `#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> nums = {2, 7, 11, 15};
    int target = 9;
    for (int i = 0; i < (int)nums.size(); ++i)
        for (int j = i + 1; j < (int)nums.size(); ++j)
            if (nums[i] + nums[j] == target) { cout << i << " " << j << "\\n"; return 0; }
    return 0;
}`,
        rust_code: `fn main() {
    let nums = [2, 7, 11, 15];
    let target = 9;
    for i in 0..nums.len() {
        for j in (i + 1)..nums.len() {
            if nums[i] + nums[j] == target { println!("{} {}", i, j); return; }
        }
    }
}`,
      },
      {
        approach_type: 'better',
        description: 'Sort value+index pairs and run converging Two Pointers.',
        algorithm_steps: ['Build (value, orig_idx) pairs', 'Sort pairs by value', 'Move L++ if sum < target else R--'],
        time_complexity: 'O(n log n)',
        space_complexity: 'O(n)',
        correctness_notes: 'Sorting restores monotonicity so pointers never miss a valid pair.',
        trade_offs: 'Avoids worst-case hash collisions, though O(n log n) is slower than hash lookup.',
        python_code: `def two_sum_sorted(nums: list[int], target: int) -> list[int]:
    pairs = sorted((v, i) for i, v in enumerate(nums))
    l, r = 0, len(pairs) - 1
    while l < r:
        s = pairs[l][0] + pairs[r][0]
        if s == target:
            return [pairs[l][1], pairs[r][1]]
        if s < target:
            l += 1
        else:
            r -= 1
    return []

print(two_sum_sorted([2, 7, 11, 15], 9))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<pair<int,int>> p = {{2,0},{7,1},{11,2},{15,3}};
    sort(p.begin(), p.end());
    int l = 0, r = (int)p.size() - 1, target = 9;
    while (l < r) {
        int s = p[l].first + p[r].first;
        if (s == target) { cout << p[l].second << " " << p[r].second << "\\n"; break; }
        if (s < target) ++l; else --r;
    }
    return 0;
}`,
        rust_code: `fn main() {
    let mut p = vec![(2, 0), (7, 1), (11, 2), (15, 3)];
    p.sort_by_key(|x| x.0);
    let (mut l, mut r, target) = (0usize, p.len() - 1, 9);
    while l < r {
        let s = p[l].0 + p[r].0;
        if s == target { println!("{} {}", p[l].1, p[r].1); break; }
        if s < target { l += 1; } else { r -= 1; }
    }
}`,
      },
      {
        approach_type: 'optimal',
        description: 'Single-pass Hash Map remembering seen elements -> index.',
        algorithm_steps: ['Initialize empty map seen', 'For (i, x): check if target - x in seen', 'Insert seen[x] = i after lookup'],
        time_complexity: 'O(n)',
        space_complexity: 'O(n)',
        correctness_notes: 'First pair encountering its second element returns immediately.',
        trade_offs: 'Fastest asymptotic time; uses O(n) memory for hash table.',
        python_code: `def two_sum_optimal(nums: list[int], target: int) -> list[int]:
    seen: dict[int, int] = {}
    for i, x in enumerate(nums):
        need = target - x
        if need in seen:
            return [seen[need], i]
        seen[x] = i
    return []

print(two_sum_optimal([2, 7, 11, 15], 9))`,
        cpp_code: `#include <iostream>
#include <unordered_map>
#include <vector>
using namespace std;
int main() {
    vector<int> nums = {2, 7, 11, 15};
    unordered_map<int, int> seen;
    int target = 9;
    for (int i = 0; i < (int)nums.size(); ++i) {
        int need = target - nums[i];
        if (seen.count(need)) { cout << seen[need] << " " << i << "\\n"; return 0; }
        seen[nums[i]] = i;
    }
    return 0;
}`,
        rust_code: `use std::collections::HashMap;
fn main() {
    let nums = [2, 7, 11, 15];
    let target = 9;
    let mut seen = HashMap::new();
    for (i, &x) in nums.iter().enumerate() {
        if let Some(&j) = seen.get(&(target - x)) {
            println!("{} {}", j, i);
            return;
        }
        seen.insert(x, i);
    }
}`,
      },
    ],
  },
  {
    id: 'container-water',
    title: '11. Container With Most Water',
    pattern: 'Two Pointers (Greedy Boundary Pruning)',
    difficulty: 'medium',
    summary:
      'Choose two vertical lines i < j from heights[] so min(height[i], height[j]) * (j - i) is maximized.',
    constraints: ['2 <= n <= 10^5', '0 <= height[i] <= 10^4'],
    hints: [
      'Area = width * min(left_height, right_height). Notice the shorter wall acts as a hard ceiling.',
      'Start pointers at the widest possible gap: L = 0 and R = n - 1.',
      'If you move the TALLER pointer inward, width drops AND min-height cannot rise above the shorter wall — guaranteed strictly worse!',
      'Therefore, step whichever wall is shorter (L++ if h[L] <= h[R] else R--).',
      'Runs in O(n) single pass with O(1) memory.',
    ],
    stages: [
      {
        approach_type: 'brute_force',
        description: 'Inspect all O(n^2) pairs (i, j).',
        algorithm_steps: ['Loop i in 0..n-1', 'Loop j in i+1..n-1', 'Maximize min(h[i], h[j]) * (j - i)'],
        time_complexity: 'O(n^2)',
        space_complexity: 'O(1)',
        correctness_notes: 'Exhaustive search.',
        trade_offs: 'Times out for n = 10^5.',
        python_code: `def max_area_brute(h: list[int]) -> int:
    best = 0
    for i in range(len(h)):
        for j in range(i + 1, len(h)):
            best = max(best, min(h[i], h[j]) * (j - i))
    return best

print(max_area_brute([1, 8, 6, 2, 5, 4, 8, 7]))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> h = {1,8,6,2,5,4,8,7};
    int best = 0;
    for (int i = 0; i < (int)h.size(); ++i)
        for (int j = i + 1; j < (int)h.size(); ++j)
            best = max(best, min(h[i], h[j]) * (j - i));
    cout << best << "\\n";
    return 0;
}`,
      },
      {
        approach_type: 'optimal',
        description: 'Converging Two Pointers always advancing the shorter wall.',
        algorithm_steps: ['Set l = 0, r = n - 1', 'Update best = max(best, min(h[l], h[r]) * (r - l))', 'Move shorter pointer inward'],
        time_complexity: 'O(n)',
        space_complexity: 'O(1)',
        correctness_notes: 'Exchange argument proves discarded pairs cannot exceed current area.',
        trade_offs: 'Optimal time and O(1) extra space.',
        python_code: `def max_area(h: list[int]) -> int:
    l, r, best = 0, len(h) - 1, 0
    while l < r:
        best = max(best, min(h[l], h[r]) * (r - l))
        if h[l] < h[r]:
            l += 1
        else:
            r -= 1
    return best

print(max_area([1, 8, 6, 2, 5, 4, 8, 7]))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> h = {1,8,6,2,5,4,8,7};
    int l = 0, r = (int)h.size() - 1, best = 0;
    while (l < r) {
        best = max(best, min(h[l], h[r]) * (r - l));
        if (h[l] < h[r]) ++l; else --r;
    }
    cout << best << "\\n";
    return 0;
}`,
        rust_code: `fn main() {
    let h = [1, 8, 6, 2, 5, 4, 8, 7];
    let (mut l, mut r, mut best) = (0usize, h.len() - 1, 0);
    while l < r {
        best = best.max(h[l].min(h[r]) * (r - l) as i32);
        if h[l] < h[r] { l += 1; } else { r -= 1; }
    }
    println!("{}", best);
}`,
      },
    ],
  },
  {
    id: 'koko-bananas-bs',
    title: '875. Koko Eating Bananas (Binary Search on Answer)',
    pattern: 'Binary Search on Monotonic Answer',
    difficulty: 'medium',
    summary:
      'Find minimum integer eating speed k so all piles can be finished within h hours.',
    constraints: ['1 <= piles.length <= 10^4', 'piles.length <= h <= 10^9'],
    hints: [
      'Notice feasibility is monotonic: if speed k works in <= h hours, any speed k + 1 also works.',
      'Smallest possible answer is 1; largest useful speed is max(piles).',
      'For candidate speed mid, hours needed = sum(ceil(p / mid)) = sum((p + mid - 1) // mid).',
      'If hours <= h, try smaller speed (hi = mid); else lo = mid + 1.',
      'Complexity: O(n log max(piles)) time, O(1) space.',
    ],
    stages: [
      {
        approach_type: 'brute_force',
        description: 'Test speeds k = 1, 2, 3, ... linearly until feasible.',
        algorithm_steps: ['Loop k from 1 to max(piles)', 'Compute total hours', 'Return first valid k'],
        time_complexity: 'O(n * max(piles))',
        space_complexity: 'O(1)',
        correctness_notes: 'Linear scan over answer range.',
        trade_offs: 'Fails TLE when max(piles) reaches 10^9.',
        python_code: `def min_speed_brute(piles: list[int], h: int) -> int:
    for k in range(1, max(piles) + 1):
        if sum((p + k - 1) // k for p in piles) <= h:
            return k
    return max(piles)

print(min_speed_brute([3, 6, 7, 11], 8))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> piles = {3,6,7,11}; int h = 8;
    int mx = *max_element(piles.begin(), piles.end());
    for (int k = 1; k <= mx; ++k) {
        long long hrs = 0;
        for (int p : piles) hrs += (p + k - 1) / k;
        if (hrs <= h) { cout << k << "\\n"; break; }
    }
    return 0;
}`,
      },
      {
        approach_type: 'optimal',
        description: 'Binary search speed in [1, max(piles)] via feasibility check.',
        algorithm_steps: ['lo = 1, hi = max(piles)', 'While lo < hi: test mid', 'Narrow upper bound on feasible'],
        time_complexity: 'O(n log M)',
        space_complexity: 'O(1)',
        correctness_notes: 'Integer overflow avoided with (p + mid - 1) // mid ceiling division.',
        trade_offs: 'Optimal O(n log M) time and zero extra allocation.',
        python_code: `def min_eating_speed(piles: list[int], h: int) -> int:
    lo, hi = 1, max(piles)
    while lo < hi:
        mid = (lo + hi) // 2
        if sum((p + mid - 1) // mid for p in piles) <= h:
            hi = mid
        else:
            lo = mid + 1
    return lo

print(min_eating_speed([3, 6, 7, 11], 8))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> piles = {3, 6, 7, 11};
    int h = 8, lo = 1, hi = *max_element(piles.begin(), piles.end());
    while (lo < hi) {
        int mid = lo + (hi - lo) / 2;
        long long hrs = 0;
        for (int p : piles) hrs += (p + mid - 1) / mid;
        if (hrs <= h) hi = mid; else lo = mid + 1;
    }
    cout << lo << "\\n";
    return 0;
}`,
      },
    ],
  },
  {
    id: 'house-robber-dp',
    title: '198. House Robber (1D DP → O(1) State Compression)',
    pattern: 'Linear Dynamic Programming',
    difficulty: 'medium',
    summary:
      'Pick non-adjacent values from nums[] to maximize total sum.',
    constraints: ['1 <= nums.length <= 100', '0 <= nums[i] <= 400'],
    hints: [
      'At house i you face a binary choice: skip house i (keep dp[i-1]) or rob house i (+ dp[i-2]).',
      'Recurrence: dp[i] = max(dp[i-1], dp[i-2] + nums[i]).',
      'Naively using recursion re-computes subproblems exponentially — add memoization or bottom-up array.',
      'Look at the recurrence: dp[i] depends ONLY on the previous TWO values!',
      'Keep two rolling variables prev2, prev1 for O(n) time and O(1) space.',
    ],
    stages: [
      {
        approach_type: 'brute_force',
        description: 'Plain recursion branching rob vs skip at every index.',
        algorithm_steps: ['Base case i >= n returns 0', 'Return max(solve(i+1), nums[i] + solve(i+2))'],
        time_complexity: 'O(2^n)',
        space_complexity: 'O(n)',
        correctness_notes: 'Direct decision tree exploration.',
        trade_offs: 'Exponential time explosion for n > 40.',
        python_code: `def rob_brute(nums: list[int], i: int = 0) -> int:
    if i >= len(nums):
        return 0
    return max(rob_brute(nums, i + 1), nums[i] + rob_brute(nums, i + 2))

print(rob_brute([2, 7, 9, 3, 1]))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int solve(const vector<int>& a, int i) {
    if (i >= (int)a.size()) return 0;
    return max(solve(a, i + 1), a[i] + solve(a, i + 2));
}
int main() { cout << solve({2,7,9,3,1}, 0) << "\\n"; return 0; }`,
      },
      {
        approach_type: 'optimal',
        description: 'Space-compressed rolling two-state DP.',
        algorithm_steps: ['Track prev2 = 0, prev1 = 0', 'For each x: cur = max(prev1, prev2 + x)', 'Shift prev2 = prev1, prev1 = cur'],
        time_complexity: 'O(n)',
        space_complexity: 'O(1)',
        correctness_notes: 'Maintains optimal prefix invariant at every index.',
        trade_offs: 'Optimal O(n) time and O(1) extra memory.',
        python_code: `def rob(nums: list[int]) -> int:
    prev2 = prev1 = 0
    for x in nums:
        prev2, prev1 = prev1, max(prev1, prev2 + x)
    return prev1

print(rob([2, 7, 9, 3, 1]))`,
        cpp_code: `#include <algorithm>
#include <iostream>
#include <vector>
using namespace std;
int main() {
    vector<int> nums = {2, 7, 9, 3, 1};
    int prev2 = 0, prev1 = 0;
    for (int x : nums) {
        int cur = max(prev1, prev2 + x);
        prev2 = prev1;
        prev1 = cur;
    }
    cout << prev1 << "\\n";
    return 0;
}`,
      },
    ],
  },
]
