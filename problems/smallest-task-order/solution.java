import java.util.*;

class Solution {
    public int[] taskOrder(int n, int[][] rules) {
        List<List<Integer>> after = new ArrayList<>();
        for (int v = 0; v < n; v++) {
            after.add(new ArrayList<>());
        }
        int[] waiting = new int[n];
        for (int[] rule : rules) {
            after.get(rule[0]).add(rule[1]);
            waiting[rule[1]]++;
        }
        PriorityQueue<Integer> ready = new PriorityQueue<>();
        for (int v = 0; v < n; v++) {
            if (waiting[v] == 0) {
                ready.add(v);
            }
        }
        int[] order = new int[n];
        int done = 0;
        while (!ready.isEmpty()) {
            int v = ready.poll();
            order[done++] = v;
            for (int w : after.get(v)) {
                if (--waiting[w] == 0) {
                    ready.add(w);
                }
            }
        }
        return done == n ? order : new int[0];
    }
}
