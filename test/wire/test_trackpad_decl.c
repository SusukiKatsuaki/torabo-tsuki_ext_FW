/*
 * trackpad: device_count follows what the BUILD declares, not a fixed 2.
 *
 * CONFIG_ZMK_TRACKPAD_CONFIG_DEV<n>_META is FW-authoritative identity. Until
 * this rule existed the store always exposed two devices, so a single-pad build
 * published device_count = 2 and the app drew a phantom second device that
 * nothing backed.
 *
 * The rule under test:
 *   - if ANY meta is non-zero the build declares exactly those slots:
 *     device_count = the number of non-zero metas, compacted into consecutive
 *     wire slots in ascending device_id order, each entry keeping its own
 *     device_id (so a central-is-left build reports ONE device, at id 1);
 *   - if NO meta is non-zero the build is legacy — 0 there means "unknown", not
 *     "absent" — and the historical two devices (ids 0, 1) stay;
 *   - on apply, a declared build maps each wire device onto its declared slot BY
 *     device_id: an undeclared id is dropped (so a blob saved by the old
 *     two-device firmware cannot resurrect the phantom after a reboot), and a
 *     declared device the wire never mentions keeps its defaults.
 *
 * The metas are compile-time, so each fixture is its OWN binary: run-tests.sh
 * builds this file three times against stubs/torabo_test_config_tp_*.h, which
 * also state the expected count/ids by hand (TORABO_TP_FIXTURE_*), so the
 * expectation is written down independently of the code that derives it.
 */

#include <errno.h>
#include <string.h>

#include <zmk_trackpad_config/config.h>

#include "torabo_test.h"

#define TP_MAGIC_LO 0x70
#define TP_MAGIC_HI 0x74

#define EXPECT_COUNT ((uint8_t)TORABO_TP_FIXTURE_COUNT)
static const uint8_t expect_ids[] = TORABO_TP_FIXTURE_IDS;

static uint16_t tp_len_v3(uint8_t devs, uint8_t layers) {
    return (uint16_t)(TP_WIRE_HDR +
                      (uint32_t)devs * (TP_WIRE_DEV_HDR_V3 + (uint32_t)layers * TP_WIRE_LAYER_V2));
}

/* Byte offset of wire slot d's device header in a full v3 blob. */
static uint32_t dev_off(uint8_t d, uint8_t layers) {
    return TP_WIRE_HDR +
           (uint32_t)d * (TP_WIRE_DEV_HDR_V3 + (uint32_t)layers * TP_WIRE_LAYER_V2);
}

static uint8_t expected_meta(uint8_t device_id) {
    switch (device_id) {
    case 0:
        return (uint8_t)CONFIG_ZMK_TRACKPAD_CONFIG_DEV0_META;
    case 1:
        return (uint8_t)CONFIG_ZMK_TRACKPAD_CONFIG_DEV1_META;
    case 2:
        return (uint8_t)CONFIG_ZMK_TRACKPAD_CONFIG_DEV2_META;
    default:
        return (uint8_t)CONFIG_ZMK_TRACKPAD_CONFIG_DEV3_META;
    }
}

static void put_bind(uint8_t *p, uint8_t beh, uint8_t mods, uint16_t param) {
    p[0] = beh;
    p[1] = mods;
    p[2] = (uint8_t)param;
    p[3] = (uint8_t)(param >> 8);
}

/* All values in range, so nothing clamps and a round-trip can be byte-exact. */
static void put_axis(uint8_t *p, uint8_t seed) {
    p[0] = (uint8_t)(seed % 4);        /* role 0..3 */
    p[1] = (uint8_t)(seed & 1);        /* direction */
    p[2] = (uint8_t)(1 + (seed % 32)); /* step 1..32 */
    put_bind(&p[3], (uint8_t)(seed % 6), (uint8_t)(seed & 0x0F), (uint16_t)(0x100 + seed));
    put_bind(&p[7], (uint8_t)((seed + 3) % 6), 0, (uint16_t)(0x200 + seed));
}

/* Everything a device's block carries is keyed on its device_id, never on its
 * wire slot, so an assertion can prove a surviving device took its settings from
 * the block that carried ITS id. */
static uint8_t seed_for(uint8_t device_id, uint8_t layer) {
    return (uint8_t)(device_id * 61u + layer * 7u + 3u);
}
static uint8_t friction_for(uint8_t device_id) { return (uint8_t)(4 + device_id); }
static uint8_t threshold_for(uint8_t device_id) { return (uint8_t)(30 + device_id); }

static uint16_t build_v3(uint8_t *buf, uint16_t cap, const uint8_t *ids, uint8_t devs,
                         uint8_t layers) {
    const uint16_t len = tp_len_v3(devs, layers);
    memset(buf, 0, cap);
    buf[0] = TP_MAGIC_LO;
    buf[1] = TP_MAGIC_HI;
    buf[2] = 3;
    buf[3] = devs;
    buf[4] = layers;
    buf[5] = TP_FLAG_GESTURES | TP_FLAG_COAST;

    uint32_t o = TP_WIRE_HDR;
    for (uint8_t d = 0; d < devs; d++) {
        const uint8_t id = ids[d];
        buf[o + 0] = id;
        buf[o + 1] = 0xFF; /* meta: the app's echo, always re-derived by the FW */
        buf[o + 2] = 1;    /* coast enable */
        buf[o + 3] = friction_for(id);
        buf[o + 4] = threshold_for(id);
        o += TP_WIRE_DEV_HDR_V3;
        for (uint8_t i = 0; i < layers; i++) {
            put_axis(&buf[o], seed_for(id, i));
            put_axis(&buf[o + TP_WIRE_AXIS], (uint8_t)(seed_for(id, i) + 7));
            o += TP_WIRE_AXIS * 2u;
            put_bind(&buf[o + 0], 1, 0x02, (uint16_t)(0x300 + i));
            put_bind(&buf[o + TP_WIRE_BIND], 3, 0, (uint16_t)(i % 4));
            put_bind(&buf[o + TP_WIRE_BIND * 2u], 2, 0, 0xE9);
            put_bind(&buf[o + TP_WIRE_BIND * 3u], 5, 0, (uint16_t)((i + 1) % 4));
            o += TP_WIRE_GEST;
        }
    }
    return len;
}

/* Every slot the encoded blob exposes is a declared one, in the declared order,
 * carrying the Kconfig meta. Shared by every case below. */
static void check_shape(const uint8_t *out, uint16_t out_len, uint8_t layers, const char *when) {
    char what[160];

    snprintf(what, sizeof(what), "%s: device_count = %u", when, EXPECT_COUNT);
    T_EQ_INT(out[3], EXPECT_COUNT, what);
    snprintf(what, sizeof(what), "%s: encoded length matches device_count", when);
    T_EQ_INT(out_len, tp_len_v3(EXPECT_COUNT, layers), what);

    for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
        const uint32_t o = dev_off(s, layers);
        snprintf(what, sizeof(what), "%s: wire slot %u carries device_id %u", when, s,
                 expect_ids[s]);
        T_EQ_INT(out[o + 0], expect_ids[s], what);
        snprintf(what, sizeof(what), "%s: wire slot %u meta = Kconfig meta of id %u", when, s,
                 expect_ids[s]);
        T_EQ_INT(out[o + 1], expected_meta(expect_ids[s]), what);
    }
}

void test_trackpad_decl(void) {
    torabo_test_begin("trackpad device declaration — " TORABO_TP_FIXTURE_NAME);

    static uint8_t wire[TP_WIRE_CAP];
    static uint8_t out[TP_WIRE_CAP];
    uint16_t out_len = 0;

    const uint8_t layers = (uint8_t)TP_MAX_LAYERS;
    const uint8_t legacy_ids[2] = {0, 1};

    T_EQ_INT((int)(sizeof(expect_ids) / sizeof(expect_ids[0])), EXPECT_COUNT,
             "fixture is self-consistent (id list length == count)");

    /* ---- (1) the DEFAULTS already have the right shape --------------------- */
    memset(out, 0xAA, sizeof(out));
    T_EQ_INT(tp_encode_wire(out, sizeof(out), &out_len), 0, "encode defaults succeeds");
    check_shape(out, out_len, layers, "defaults");

    /* ---- (2) a blob saved by the old always-two-devices firmware ------------
     * Applying it must NOT resurrect an undeclared device: the declared slots
     * take their settings from the wire block carrying their own id, and any
     * other block is dropped. This is the reboot path (NVS re-applies the saved
     * wire through tp_apply_wire), so it is what stops the phantom coming back. */
    uint16_t len = build_v3(wire, sizeof(wire), legacy_ids, 2, layers);
    T_EQ_INT(tp_apply_wire(wire, len), 0, "a 2-device wire is accepted");
    memset(out, 0xAA, sizeof(out));
    T_EQ_INT(tp_encode_wire(out, sizeof(out), &out_len), 0, "re-encode succeeds");
    check_shape(out, out_len, layers, "after a 2-device wire");
    for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
        const uint8_t id = expect_ids[s];
        const uint32_t o = dev_off(s, layers);
        char what[160];
        snprintf(what, sizeof(what), "id %u kept the wire's coast friction", id);
        T_EQ_INT(out[o + 3], friction_for(id), what);
        snprintf(what, sizeof(what), "id %u kept the wire's coast threshold", id);
        T_EQ_INT(out[o + 4], threshold_for(id), what);
        snprintf(what, sizeof(what), "id %u kept the wire's layer 0 x step", id);
        T_EQ_INT(out[o + TP_WIRE_DEV_HDR_V3 + 2], (uint8_t)(1 + seed_for(id, 0) % 32), what);
    }

    /* ---- (3) the compacted wire the app now writes round-trips exactly ------ */
    len = build_v3(wire, sizeof(wire), expect_ids, EXPECT_COUNT, layers);
    T_EQ_INT(tp_apply_wire(wire, len), 0, "the compacted wire is accepted");
    memset(out, 0xAA, sizeof(out));
    T_EQ_INT(tp_encode_wire(out, sizeof(out), &out_len), 0, "re-encode succeeds");
    T_EQ_INT(out_len, len, "re-encoded length matches the compacted wire");
    check_shape(out, out_len, layers, "after the compacted wire");
    for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
        wire[dev_off(s, layers) + 1] = expected_meta(expect_ids[s]); /* meta is FW-owned */
    }
    T_EQ_MEM(out, wire, len, "compacted wire round-trips byte-identically (meta normalised)");

#if TORABO_TP_FIXTURE_DECLARED
    /* ---- (4) a wire that mentions ONLY undeclared ids ----------------------
     * Nothing is adopted, nothing is invented: the declared set stays, back at
     * its defaults (coast off), because no wire block claimed it. */
    uint8_t stranger = 0xFF;
    for (uint8_t d = 0; d < TP_MAX_DEVICES; d++) {
        bool declared = false;
        for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
            declared = declared || (expect_ids[s] == d);
        }
        if (!declared) {
            stranger = d;
            break;
        }
    }
    T_CHECK(stranger != 0xFF, "the fixture leaves at least one id undeclared");

    len = build_v3(wire, sizeof(wire), &stranger, 1, layers);
    T_EQ_INT(tp_apply_wire(wire, len), 0, "a wire of only-undeclared devices is accepted");
    memset(out, 0xAA, sizeof(out));
    T_EQ_INT(tp_encode_wire(out, sizeof(out), &out_len), 0, "re-encode succeeds");
    check_shape(out, out_len, layers, "after an all-undeclared wire");
    for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
        const uint32_t o = dev_off(s, layers);
        T_EQ_INT(out[o + 2], 0, "an unmentioned declared device is back at coast DISABLED");
        T_EQ_INT(out[o + 3], TP_COAST_FRICTION_DEFAULT, "…and at the default friction");
        T_EQ_INT(out[o + 4], TP_COAST_THRESHOLD_DEFAULT, "…and at the default threshold");
    }
#endif

    /* ---- (5) v1 takes the same route --------------------------------------- */
    {
        const uint16_t v1_len =
            (uint16_t)(TP_WIRE_HDR +
                       2u * (TP_WIRE_DEV_HDR + (uint32_t)layers * TP_WIRE_LAYER_V1));
        memset(wire, 0, sizeof(wire));
        wire[0] = TP_MAGIC_LO;
        wire[1] = TP_MAGIC_HI;
        wire[2] = 1;
        wire[3] = 2;
        wire[4] = layers;
        wire[5] = 0;
        uint32_t o = TP_WIRE_HDR;
        for (uint8_t d = 0; d < 2; d++) {
            wire[o] = legacy_ids[d];
            o += TP_WIRE_DEV_HDR;
            for (uint8_t i = 0; i < layers; i++) {
                wire[o + 0] = 1; /* SCROLL */
                wire[o + 2] = (uint8_t)(2 + legacy_ids[d]);
                o += TP_WIRE_LAYER_V1;
            }
        }
        T_EQ_INT(tp_apply_wire(wire, v1_len), 0, "a 2-device v1 wire is accepted");
        memset(out, 0xAA, sizeof(out));
        T_EQ_INT(tp_encode_wire(out, sizeof(out), &out_len), 0, "re-encode succeeds");
        check_shape(out, out_len, layers, "after a 2-device v1 wire");
        for (uint8_t s = 0; s < EXPECT_COUNT; s++) {
            const uint32_t off = dev_off(s, layers) + TP_WIRE_DEV_HDR_V3;
            T_EQ_INT(out[off + 2], (uint8_t)(2 + expect_ids[s]),
                     "v1: the declared id kept the step from its OWN wire block");
        }
    }
}
