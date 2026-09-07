/*
 * Trackpad device-declaration fixture A: ONE declared pad, on wire id 0.
 *
 * Force-included AFTER stubs/torabo_test_config.h (see run-tests.sh's dedicated
 * `wire_tests_tp_dev0` binary), so it starts from that baseline and overrides
 * only the four per-device identity bytes.
 *
 * The build this stands for: central = right half, a pad on the LEFT half's
 * extender FPC and nothing else pointing. The peripheral's exported pointing
 * device is wire id 0, so DEV0 carries TP_META(LEFT=1, EXT=2, PAD=1) = 25 and
 * every other slot is unpopulated. Before the compaction rule the wire still
 * said device_count = 2 and the app drew a second, unbacked "device 1".
 */
#pragma once

#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META

#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META 25 /* 0x19 = left / extender / pad */
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META 0

/* What test_trackpad_decl.c must observe. Stated here, not derived from the
 * metas above, so the expectation and the rule are written down independently. */
#define TORABO_TP_FIXTURE_NAME "one declared pad on wire id 0"
#define TORABO_TP_FIXTURE_DECLARED 1
#define TORABO_TP_FIXTURE_COUNT 1
#define TORABO_TP_FIXTURE_IDS                                                                      \
    { 0 }
