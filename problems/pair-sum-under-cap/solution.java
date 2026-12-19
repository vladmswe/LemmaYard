import java.util.*;

class Solution {
    public int bestPairSum(int[] prices, int cap) {
        int[] ordered = prices.clone();
        Arrays.sort(ordered);
        int lo = 0;
        int hi = ordered.length - 1;
        long best = -1;
        while (lo < hi) {
            long total = (long) ordered[lo] + ordered[hi];
            if (total <= cap) {
                best = Math.max(best, total);
                lo++;
            } else {
                hi--;
            }
        }
        return (int) best;
    }
}
