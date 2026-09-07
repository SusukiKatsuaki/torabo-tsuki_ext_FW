/*
 * Trackpad device-declaration fixture C: NOTHING declared (the legacy build).
 *
 * Force-included AFTER stubs/torabo_test_config.h (see run-tests.sh's dedicated
 * `wire_tests_tp_legacy` binary), overriding its two real metas back to the
 * Kconfig default of 0.
 *
 * This is every conf that never adopted the identity Kconfigs. There, meta 0
 * means "unknown identity", NOT "slot absent", so the compaction rule must not
 * fire: device_count stays TP_DEFAULT_DEVICE_COUNT with ids 0 and 1, exactly as
 * before, and the wire keeps deciding the count on apply. Firmware already in
 * the field must not lose a device to a firmware update.
 */
#pragma once

#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META
#undef CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META

#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META 0
#define CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META 0

#define TORABO_TP_FIXTURE_NAME "no identity declared (legacy build)"
#define TORABO_TP_FIXTURE_DECLARED 0
#define TORABO_TP_FIXTURE_COUNT 2
#define TORABO_TP_FIXTURE_IDS                                                                      \
    { 0, 1 }
