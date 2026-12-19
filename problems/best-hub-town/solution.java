import java.util.*;

class Solution {
    public long[] bestHub(int[] parent, int[] population, int[] roadLength) {
        int n = parent.length;
        // Children lists as arrays (head / next), then a BFS order from town 0.
        int[] head = new int[n];
        int[] next = new int[n];
        Arrays.fill(head, -1);
        for (int v = 1; v < n; v++) {
            next[v] = head[parent[v]];
            head[parent[v]] = v;
        }
        int[] order = new int[n];
        int size = 1;
        for (int i = 0; i < size; i++) {
            for (int c = head[order[i]]; c != -1; c = next[c]) {
                order[size++] = c;
            }
        }
        long[] below = new long[n]; // residents in the subtree of each town
        long[] depth = new long[n]; // distance from town 0
        long total = 0;
        for (int i = 1; i < n; i++) {
            int v = order[i];
            depth[v] = depth[parent[v]] + roadLength[v];
        }
        for (int i = n - 1; i >= 0; i--) {
            int v = order[i];
            below[v] += population[v];
            total += population[v] * depth[v];
            if (v != 0) {
                below[parent[v]] += below[v];
            }
        }
        long everyone = below[0];
        long[] cost = new long[n];
        cost[0] = total;
        long bestTotal = total;
        int bestTown = 0;
        for (int i = 1; i < n; i++) {
            int v = order[i];
            cost[v] = cost[parent[v]] + roadLength[v] * (everyone - 2 * below[v]);
            if (cost[v] < bestTotal || (cost[v] == bestTotal && v < bestTown)) {
                bestTotal = cost[v];
                bestTown = v;
            }
        }
        return new long[] {bestTown, bestTotal};
    }
}
