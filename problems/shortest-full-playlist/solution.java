import java.util.*;

class Solution {
    public int shortestFullSegment(int[] genres) {
        int n = genres.length;
        if (n == 0) {
            return 0;
        }
        // Genre ids are up to 10^9: renumber them 0..need-1 first.
        int[] sorted = genres.clone();
        Arrays.sort(sorted);
        int need = 0;
        for (int i = 0; i < n; i++) {
            if (i == 0 || sorted[i] != sorted[i - 1]) {
                sorted[need++] = sorted[i];
            }
        }
        int[] id = new int[n];
        for (int i = 0; i < n; i++) {
            id[i] = Arrays.binarySearch(sorted, 0, need, genres[i]);
        }
        int[] inside = new int[need];
        int present = 0;
        int best = n;
        int left = 0;
        for (int right = 0; right < n; right++) {
            if (inside[id[right]]++ == 0) {
                present++;
            }
            while (present == need) {
                best = Math.min(best, right - left + 1);
                if (--inside[id[left]] == 0) {
                    present--;
                }
                left++;
            }
        }
        return best;
    }
}
