import java.util.*;

class Solution {
    public int[] bannerWidths(int[] heights) {
        int n = heights.length;
        int[] left = new int[n]; // nearest index to the left with a smaller height
        int[] right = new int[n]; // nearest index to the right with a smaller height
        Arrays.fill(left, -1);
        Arrays.fill(right, n);
        int[] stack = new int[n];
        int top = 0;
        for (int i = 0; i < n; i++) {
            int h = heights[i];
            while (top > 0 && heights[stack[top - 1]] > h) {
                right[stack[--top]] = i;
            }
            // The new top has height <= h; skip equal heights for the left limit.
            int j = top - 1;
            stack[top++] = i;
            if (j >= 0) {
                left[i] = heights[stack[j]] < h ? stack[j] : left[stack[j]];
            }
        }
        int[] widths = new int[n];
        for (int i = 0; i < n; i++) {
            widths[i] = right[i] - left[i] - 1;
        }
        return widths;
    }
}
