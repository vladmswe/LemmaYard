import java.util.*;

class Solution {
    public int cheapestRoute(int n, int[][] roads, int passes, int source, int target) {
        List<List<int[]>> adj = new ArrayList<>();
        for (int v = 0; v < n; v++) {
            adj.add(new ArrayList<>());
        }
        for (int[] road : roads) {
            adj.get(road[0]).add(new int[] {road[1], road[2]});
            adj.get(road[1]).add(new int[] {road[0], road[2]});
        }
        int layers = passes + 1;
        // dist[v * layers + k]: cheapest toll to reach v having used k passes.
        long[] dist = new long[n * layers];
        Arrays.fill(dist, Long.MAX_VALUE);
        dist[source * layers] = 0;
        // Heap entries: {toll so far, v * layers + k}.
        PriorityQueue<long[]> heap = new PriorityQueue<>((a, b) -> Long.compare(a[0], b[0]));
        heap.add(new long[] {0, source * layers});
        while (!heap.isEmpty()) {
            long[] top = heap.poll();
            long d = top[0];
            int state = (int) top[1];
            if (d > dist[state]) {
                continue;
            }
            int v = state / layers;
            int k = state % layers;
            if (v == target) {
                return (int) d;
            }
            for (int[] edge : adj.get(v)) {
                int w = edge[0];
                long nd = d + edge[1];
                if (nd < dist[w * layers + k]) {
                    dist[w * layers + k] = nd;
                    heap.add(new long[] {nd, w * layers + k});
                }
                if (k < passes && d < dist[w * layers + k + 1]) {
                    dist[w * layers + k + 1] = d;
                    heap.add(new long[] {d, w * layers + k + 1});
                }
            }
        }
        return -1;
    }
}
