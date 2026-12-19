import java.util.*;

class Solution {
    public int countEvenXorPairs(int[] nums) {
        // popcount(a ^ b) has the same parity as popcount(a) + popcount(b).
        long odd = 0;
        for (int x : nums) {
            odd += Integer.bitCount(x) & 1;
        }
        long even = nums.length - odd;
        return (int) (odd * (odd - 1) / 2 + even * (even - 1) / 2);
    }
}
