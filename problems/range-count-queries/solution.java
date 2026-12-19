import java.util.*;

class Solution {
    /** Number of values in `sorted` that are smaller than `x`. */
    private static int countBelow(int[] sorted, long x) {
        int lo = 0;
        int hi = sorted.length;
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

    public int[] countInRanges(int[] values, int[][] queries) {
        int[] sorted = values.clone();
        Arrays.sort(sorted);
        int[] answers = new int[queries.length];
        for (int j = 0; j < queries.length; j++) {
            int lo = queries[j][0];
            int hi = queries[j][1];
            answers[j] = lo > hi ? 0 : countBelow(sorted, (long) hi + 1) - countBelow(sorted, lo);
        }
        return answers;
    }
}
