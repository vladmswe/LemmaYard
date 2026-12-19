import java.util.*;

class Solution {
    public int[] serverFinishTimes(int servers, int[] jobs) {
        int[] finish = new int[servers];
        // (time it becomes idle, number): the earliest time first, then the smallest number.
        PriorityQueue<int[]> idle = new PriorityQueue<>((a, b) -> a[0] != b[0] ? Integer.compare(a[0], b[0]) : Integer.compare(a[1], b[1]));
        for (int k = 0; k < servers; k++) {
            idle.add(new int[] {0, k});
        }
        for (int length : jobs) {
            int[] server = idle.poll();
            finish[server[1]] = server[0] + length;
            idle.add(new int[] {finish[server[1]], server[1]});
        }
        return finish;
    }
}
