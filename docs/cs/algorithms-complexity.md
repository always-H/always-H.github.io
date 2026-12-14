# 算法复杂度与渐近分析

> 本篇是一个示例学习笔记，演示了数学公式、表格、提示框和代码块在笔记本中的显示效果。

## 1. 渐近记号定义

设 $T(n)$ 为输入规模为 $n$ 时算法的运行时间：

- **$O$（渐近上界）**：若存在正常数 $c$ 和 $n_0$，使得对所有 $n \ge n_0$ 都有 $0 \le T(n) \le c \cdot g(n)$，则记作 $T(n) = O(g(n))$。
- **$\Omega$（渐近下界）**：描述算法运行时间的增长下界，即 $T(n) \ge c \cdot g(n)$。
- **$\Theta$（紧确界）**：当且仅当 $T(n) = O(g(n))$ 且 $T(n) = \Omega(g(n))$ 时，记作 $T(n) = \Theta(g(n))$。

## 2. 主定理（Master Theorem）

对于分治递推关系式：

$$
T(n) = aT\left(\frac{n}{b}\right) + f(n), \quad a \ge 1,\ b > 1
$$

令临界指数 $c_{\text{crit}} = \log_b a$：

1. 若 $f(n) = O(n^{c_{\text{crit}} - \epsilon})$，则 $T(n) = \Theta(n^{\log_b a})$。
2. 若 $f(n) = \Theta(n^{c_{\text{crit}}} \log^k n)$，则 $T(n) = \Theta(n^{\log_b a} \log^{k+1} n)$。
3. 若 $f(n) = \Omega(n^{c_{\text{crit}} + \epsilon})$ 且满足正则条件，则 $T(n) = \Theta(f(n))$。

::: tip 常见实例：归并排序
归并排序满足 $T(n) = 2T(n/2) + \Theta(n)$，此时 $\log_2 2 = 1$，符合主定理第 2 种情况（$k=0$），因此时间复杂度为 $\Theta(n \log n)$。
:::

## 3. 常见复杂度对比

| 复杂度 | 名称 | 典型算法示例 | $n = 10^4$ 约操作次数 |
| :--- | :--- | :--- | :--- |
| $O(1)$ | 常数级 | 哈希表查找、数组下标访问 | $1$ |
| $O(\log n)$ | 对数级 | 二分查找 | $\approx 13$ |
| $O(n)$ | 线性级 | 单层遍历、双指针 | $10^4$ |
| $O(n \log n)$ | 线性对数级 | 快速排序、归并排序 | $\approx 1.3 \times 10^5$ |
| $O(n^2)$ | 平方级 | 冒泡排序、暴力双重循环 | $10^8$ |

## 4. 代码示例：二分查找

```python
def binary_search(nums: list[int], target: int) -> int:
    left, right = 0, len(nums) - 1
    while left <= right:
        mid = left + (right - left) // 2
        if nums[mid] == target:
            return mid
        elif nums[mid] < target:
            left = mid + 1
        else:
            right = mid - 1
    return -1
```
