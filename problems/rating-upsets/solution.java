import java.util.*;

class Solution {
    /** Index of the first value in `sorted` that is not smaller than `x`. */
    private static int lowerBound(int[] sorted, int size, long x) {
        int lo = 0;
        int hi = size;
        while (lo < hi) {
            int mid = (lo + hi) >>> 1;
            if (sorted[mid] < x) {
                lo = mid + 1;
            } else {
                hi = mid;
            }
        }
        return lo;
    }

    public int countUpsets(int[] ratings, int gap) {
        int[] values = ratings.clone();
        Arrays.sort(values);
        int size = 0;
        for (int i = 0; i < values.length; i++) {
            if (i == 0 || values[i] != values[i - 1]) {
                values[size++] = values[i];
            }
        }
        long[] tree = new long[size + 1]; // Fenwick tree over value ranks
        long total = 0;
        // Walk from the right: for ratings[i], count later ratings r with r < ratings[i] - gap.
        for (int i = ratings.length - 1; i >= 0; i--) {
            long x = ratings[i];
            for (int k = lowerBound(values, size, x - gap); k > 0; k -= k & -k) {
                total += tree[k];
            }
            for (int k = lowerBound(values, size, x) + 1; k <= size; k += k & -k) {
                tree[k]++;
            }
        }
        return (int) total;
    }
}
