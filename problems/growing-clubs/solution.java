import java.util.*;

class Solution {
    private int[] parent;

    private int find(int x) {
        while (parent[x] != x) {
            parent[x] = parent[parent[x]];
            x = parent[x];
        }
        return x;
    }

    public int[] largestClubAfterEach(int n, int[][] friendships) {
        parent = new int[n];
        int[] size = new int[n];
        for (int i = 0; i < n; i++) {
            parent[i] = i;
            size[i] = 1;
        }
        int largest = 1;
        int[] out = new int[friendships.length];
        for (int i = 0; i < friendships.length; i++) {
            int ra = find(friendships[i][0]);
            int rb = find(friendships[i][1]);
            if (ra != rb) {
                if (size[ra] < size[rb]) {
                    int t = ra;
                    ra = rb;
                    rb = t;
                }
                parent[rb] = ra;
                size[ra] += size[rb];
                largest = Math.max(largest, size[ra]);
            }
            out[i] = largest;
        }
        return out;
    }
}
