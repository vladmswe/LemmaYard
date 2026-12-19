import java.util.*;

class Solution {
    public long countBalanced(String votes) {
        int n = votes.length();
        // seen[balance + n]: how many prefixes so far have this balance.
        int[] seen = new int[2 * n + 1];
        int balance = 0;
        seen[n] = 1;
        long total = 0;
        for (int i = 0; i < n; i++) {
            char v = votes.charAt(i);
            if (v == 'Y') {
                balance++;
            } else if (v == 'N') {
                balance--;
            }
            total += seen[balance + n];
            seen[balance + n]++;
        }
        return total;
    }
}
