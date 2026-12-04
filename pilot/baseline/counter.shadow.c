void counter_scan(int event, int reset, int productive, int *previous, int *seen, int *total) {
    if (reset) { *total = 0; } else if (productive && event && !*previous) { if (*total < 3) ++*total; }
    *previous = event;
    *seen = 1;
}
