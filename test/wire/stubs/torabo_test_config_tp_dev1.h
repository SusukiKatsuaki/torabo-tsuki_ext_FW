/*
 * Trackpad device-declaration fixture B: ONE declared pad, on wire id 1.
 *
 * Force-included AFTER stubs/torabo_test_config.h (see run-tests.sh's dedicated
 * `wire_tests_tp_dev1` binary).
 *
 * The build this stands for: central = LEFT half, its own extender FPC carries
 * the only pad, and the right-hand peripheral exports no pointing device. Wire
 * id 1 is by definition "the central's extender pad", so the single real device
 * sits at id 1 with DEV0 unpopulated — the pattern that makes slot-position
 * defaults wrong and forces the id (not the index) to pick them.
 */
#pragma once

#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META

#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META 25 /* 0x19 = left / extender / pad */
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META 0

#define TORABO_TP_FIXTURE_NAME "one declared pad on wire id 1 (central is left)"
#define TORABO_TP_FIXTURE_DECLARED 1
#define TORABO_TP_FIXTURE_COUNT 1
#define TORABO_TP_FIXTURE_IDS                                                                      \
    { 1 }
