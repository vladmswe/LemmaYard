import java.util.*;

class Solution {
    public int[] busiestMoment(int[][] sessions) {
        int m = sessions.length;
        // Events as (time, change) packed into one long; at equal times logouts
        // (-1) sort before logins (+1).
        long[] events = new long[2 * m];
        for (int i = 0; i < m; i++) {
            events[2 * i] = (long) sessions[i][0] * 2 + 1;
            events[2 * i + 1] = (long) sessions[i][1] * 2;
        }
        Arrays.sort(events);
        int online = 0;
        int best = 0;
        int when = 0;
        int i = 0;
        while (i < events.length) {
            long t = events[i] / 2;
            while (i < events.length && events[i] / 2 == t) {
                online += (events[i] & 1) == 1 ? 1 : -1;
                i++;
            }
            if (online > best) {
                best = online;
                when = (int) t;
            }
        }
        return new int[] {best, when};
    }
}
