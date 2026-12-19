import java.util.*;

class Solution {
    public int shortestTour(int[][] points) {
        int n = points.length;
        long[][] dist = new long[n][n];
        for (int a = 0; a < n; a++) {
            for (int b = 0; b < n; b++) {
                dist[a][b] = Math.abs((long) points[a][0] - points[b][0]) + Math.abs((long) points[a][1] - points[b][1]);
            }
        }
        long inf = Long.MAX_VALUE;
        int full = 1 << n;
        // best[mask][v]: shortest run from 0 stamping exactly `mask`, standing at v.
        long[][] best = new long[full][n];
        for (long[] row : best) {
            Arrays.fill(row, inf);
        }
        best[1][0] = 0;
        for (int mask = 1; mask < full; mask += 2) { // masks that contain checkpoint 0
            for (int v = 0; v < n; v++) {
                long here = best[mask][v];
                if (here == inf) {
                    continue;
                }
                for (int w = 0; w < n; w++) {
                    int bit = 1 << w;
                    if ((mask & bit) != 0) {
                        continue;
                    }
                    long cand = here + dist[v][w];
                    if (cand < best[mask | bit][w]) {
                        best[mask | bit][w] = cand;
                    }
                }
            }
        }
        long answer = inf;
        for (long value : best[full - 1]) {
            answer = Math.min(answer, value);
        }
        return (int) answer;
    }
}
