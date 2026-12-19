import java.util.*;

class Solution {
    public int mergeCost(int[] piles) {
        int n = piles.length;
        if (n <= 1) {
            return 0;
        }
        long[] prefix = new long[n + 1];
        for (int i = 0; i < n; i++) {
            prefix[i + 1] = prefix[i] + piles[i];
        }
        // best[i][j]: cheapest way to turn piles[i..j] into one pile.
        long[][] best = new long[n][n];
        for (int length = 2; length <= n; length++) {
            for (int i = 0; i + length - 1 < n; i++) {
                int j = i + length - 1;
                long cheapest = Long.MAX_VALUE;
                for (int k = i; k < j; k++) {
                    cheapest = Math.min(cheapest, best[i][k] + best[k + 1][j]);
                }
                best[i][j] = cheapest + prefix[j + 1] - prefix[i];
            }
        }
        return (int) best[0][n - 1];
    }
}
