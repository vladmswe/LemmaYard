import java.util.*;

class Solution {
    private int n;
    private int full;
    private int[] blocked;

    private int place(int r, int cols, int diag, int anti) {
        if (r == n) {
            return 1;
        }
        int total = 0;
        int free = full & ~(cols | diag | anti | blocked[r]);
        while (free != 0) {
            int bit = free & -free;
            free ^= bit;
            total += place(r + 1, cols | bit, ((diag | bit) << 1) & full, (anti | bit) >> 1);
        }
        return total;
    }

    public int countQueenLayouts(String[] board) {
        n = board.length;
        full = (1 << n) - 1;
        blocked = new int[n];
        for (int r = 0; r < n; r++) {
            for (int c = 0; c < n; c++) {
                if (board[r].charAt(c) == 'x') {
                    blocked[r] |= 1 << c;
                }
            }
        }
        return place(0, 0, 0, 0);
    }
}
