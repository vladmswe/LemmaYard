import java.util.*;

class Solution {
    public int longestAlarmStreak(int[] load, int k, long limit) {
        int n = load.length;
        if (k > n) {
            return 0;
        }
        long window = 0;
        for (int i = 0; i < k; i++) {
            window += load[i];
        }
        int best = 0;
        int streak = 0;
        for (int s = 0; s + k <= n; s++) {
            if (s > 0) {
                window += load[s + k - 1] - load[s - 1];
            }
            if (window > limit) {
                streak++;
                best = Math.max(best, streak);
            } else {
                streak = 0;
            }
        }
        return best;
    }
}
