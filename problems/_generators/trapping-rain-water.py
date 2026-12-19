import random

from lib import fuzz, reference, write_tests

SLUG = "trapping-rain-water"


def brute(inp):
    """Quadratic: for every column, the tallest column on each side by a full scan."""
    h = inp["height"]
    return sum(min(max(h[: i + 1]), max(h[i:])) - h[i] for i in range(len(h)))


def by_sides(inp):
    """Linear, independent of the reference: prefix and suffix maxima arrays."""
    h = inp["height"]
    n = len(h)
    if n == 0:
        return 0
    left, right = [0] * n, [0] * n
    left[0], right[-1] = h[0], h[-1]
    for i in range(1, n):
        left[i] = max(left[i - 1], h[i])
    for i in range(n - 2, -1, -1):
        right[i] = max(right[i + 1], h[i])
    return sum(min(left[i], right[i]) - h[i] for i in range(n))


def check(inp):
    return brute(inp) if len(inp["height"]) <= 2000 else by_sides(inp)


def main():
    rng = random.Random(18)
    ref = reference(SLUG)
    fuzz(ref, brute, lambda i: {"height": [rng.randint(0, rng.choice([1, 3, 10, 10**5]))
                                           for _ in range(rng.randint(0, 14))]}, rounds=600)
    fuzz(ref, by_sides, lambda i: {"height": [rng.randint(0, 10**5) for _ in range(rng.randint(0, 3000))]},
         rounds=60, label="fuzz by_sides")
    cases = [
        ({"height": [3, 0, 2, 0, 4]}, True),
        ({"height": [5, 2, 1, 2, 1, 5]}, True),
        ({"height": []}, False),
        ({"height": [7]}, False),
        ({"height": [4, 1]}, False),
        ({"height": [3, 3, 3, 3, 3]}, False),
        ({"height": [0, 0, 0, 0]}, False),
        ({"height": [1, 2, 3, 4, 5, 6]}, False),
        ({"height": [6, 5, 4, 3, 2, 1]}, False),
        ({"height": [1, 2, 3, 4, 3, 2, 1]}, False),
        ({"height": [5, 4, 3, 2, 1, 2, 3, 4, 5]}, False),
        ({"height": [2, 0, 2, 0, 2, 0, 2]}, False),
    ]
    # Larger ones: random heights, a V-shaped valley, two tall walls around
    # low noise, and the same at the largest length, whose answer is above 2^31.
    cases.append(({"height": [rng.randint(0, 10**5) for _ in range(12000)]}, False))
    cases.append(({"height": [10**5 - 10 * min(i, 11999 - i) for i in range(12000)]}, False))
    cases.append(({"height": [10**5] + [rng.randint(0, 49) for _ in range(19998)] + [10**5]}, False))
    cases.append(({"height": [10**5] + [rng.randint(0, 9) for _ in range(10**5 - 2)] + [10**5]}, False))
    write_tests(SLUG, cases, ref, check, brute_ok=lambda inp: True)


if __name__ == "__main__":
    main()
