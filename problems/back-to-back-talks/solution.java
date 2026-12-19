import java.util.*;

class Solution {
    public int maxTalks(int[][] talks) {
        // Greedy: always take the compatible talk that ends first.
        long[][] spans = new long[talks.length][];
        for (int i = 0; i < talks.length; i++) {
            spans[i] = new long[] {(long) talks[i][0] + talks[i][1], talks[i][0]};
        }
        Arrays.sort(spans, (a, b) -> a[0] != b[0] ? Long.compare(a[0], b[0]) : Long.compare(a[1], b[1]));
        int attended = 0;
        long freeAt = Long.MIN_VALUE;
        for (long[] span : spans) {
            if (span[1] >= freeAt) {
                attended++;
                freeAt = span[0];
            }
        }
        return attended;
    }
}
