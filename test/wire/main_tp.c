/*
 * torabo-tsuki_ext_FW — trackpad device-declaration fixtures.
 *
 * CONFIG_ZMK_TRACKPAD_CONFIG_DEV<n>_META is compile-time, so "what does this
 * build declare?" cannot be varied at runtime inside the main wire_tests_l*
 * binary (whose fixture declares two pads and pins the goldens for it). Same
 * shape as main_decl.c: this main compiles ONLY the trackpad codec plus
 * test_trackpad_decl.c, and run-tests.sh builds it once per
 * stubs/torabo_test_config_tp_*.h override — one declared pad at id 0, one at
 * id 1, and the legacy "nothing declared" build.
 */

#include <stdio.h>

#include "torabo_test.h"

int torabo_test_passed = 0;
int torabo_test_failed = 0;
const char *torabo_test_group = "?";

void torabo_test_begin(const char *group) {
    torabo_test_group = group;
    printf("\n== %s ==\n", group);
}

void torabo_test_report_pass(const char *what) {
    torabo_test_passed++;
    printf("  ok   %s\n", what);
}

void torabo_test_report_fail(const char *what, const char *detail) {
    torabo_test_failed++;
    printf("  FAIL %s  (%s)\n", what, detail ? detail : "");
}

void torabo_test_hexdiff(const uint8_t *got, const uint8_t *want, size_t len) {
    size_t shown = 0;
    for (size_t i = 0; i < len && shown < 16; i++) {
        if (got[i] != want[i]) {
            printf("       byte %zu: got 0x%02x want 0x%02x\n", i, got[i], want[i]);
            shown++;
        }
    }
}

int main(void) {
    printf("torabo wire golden tests — trackpad fixture: %s\n", TORABO_TP_FIXTURE_NAME);

    test_trackpad_decl();

    printf("\n---------------------------------------------\n");
    printf("passed: %d   failed: %d\n", torabo_test_passed, torabo_test_failed);
    if (torabo_test_failed) {
        printf("RESULT: FAIL\n");
        return 1;
    }
    printf("RESULT: PASS\n");
    return 0;
}
