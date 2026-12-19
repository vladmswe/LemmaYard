import java.util.*;

class Solution {
    public String squeeze(String text) {
        int n = text.length();
        StringBuilder squeezed = new StringBuilder();
        int i = 0;
        while (i < n) {
            int j = i;
            while (j < n && text.charAt(j) == text.charAt(i)) {
                j++;
            }
            squeezed.append(text.charAt(i));
            if (j - i >= 2) {
                squeezed.append(j - i);
            }
            i = j;
        }
        return squeezed.length() < n ? squeezed.toString() : text;
    }
}
