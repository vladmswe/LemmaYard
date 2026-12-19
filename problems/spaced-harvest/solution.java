import java.util.*;

class Solution {
    public int spacedHarvest(int[] yields, int gap) {
        int n = yields.length;
        // best[i + 1] = largest total using only trees 0..i.
        long[] best = new long[n + 1];
        for (int i = 0; i < n; i++) {
            int prev = i - gap; // best[i - gap] covers trees 0..i-gap-1
            long take = yields[i] + (prev > 0 ? best[prev] : 0);
            best[i + 1] = Math.max(best[i], take);
        }
        return (int) best[n];
    }
}
