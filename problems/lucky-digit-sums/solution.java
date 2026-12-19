import java.util.*;

class Solution {
    public int countLucky(int lo, int hi, int k) {
        // Digit sum of lo once, then update it incrementally: adding 1 turns
        // every trailing 9 into 0 (-9 each) and raises the next digit by 1.
        int s = 0;
        for (int x = lo; x > 0; x /= 10) {
            s += x % 10;
        }
        int count = 0;
        int n = lo;
        while (true) {
            if (s % k == 0) {
                count++;
            }
            if (n == hi) {
                break;
            }
            for (int m = n; m % 10 == 9; m /= 10) {
                s -= 9;
            }
            s++;
            n++;
        }
        return count;
    }
}
