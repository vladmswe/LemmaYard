import java.util.*;

class Solution {
    public int deepestNesting(String text) {
        char[] stack = new char[text.length()];
        int top = 0;
        int deepest = 0;
        for (int i = 0; i < text.length(); i++) {
            char ch = text.charAt(i);
            if (ch == '(' || ch == '[' || ch == '{') {
                stack[top++] = ch;
                deepest = Math.max(deepest, top);
            } else if (ch == ')' || ch == ']' || ch == '}') {
                char partner = ch == ')' ? '(' : ch == ']' ? '[' : '{';
                if (top == 0 || stack[top - 1] != partner) {
                    return -1;
                }
                top--;
            }
        }
        return top > 0 ? -1 : deepest;
    }
}
