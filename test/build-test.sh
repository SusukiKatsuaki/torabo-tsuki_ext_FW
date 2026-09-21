#!/bin/bash
#
# Compile-test harness for torabo-tsuki_ext_FW (the combined feature module).
#
# Two modes:
#
#   1) single build (historical behaviour)
#        ./test/build-test.sh
#        SHIELD=torabo_tsuki_lp_right ./test/build-test.sh
#
#   2) config LIST — build a whole regression matrix in ONE container and print
#      a table (config, shield, OK/NG, FLASH, RAM):
#        ./test/build-test.sh --configs test/build-configs.txt
#
#      Each non-blank, non-'#' line of the list is four '|'-separated fields:
#
#        name | shield | snippets | cppflags
#
#        name      free-form label for the report
#        shield    torabo_tsuki_lp_left | torabo_tsuki_lp_right | ...
#        snippets  the -S string, exactly as build.yaml's `snippet:` value
#        cppflags  the value of -DDTS_EXTRA_CPPFLAGS, ';'-separated, or empty
#
#      Every build's generated devicetree is kept as
#      <workspace>/dts/<name>.dts so the old and new snippet paths can be
#      diffed (PLAN-snippet-consolidation.md stage 1, check #2), and every
#      built image as <workspace>/artifacts/<name>.uf2.
#
# The parent config repo is mounted READ-ONLY at /hub and never modified. Point
# HUB_DIR at a scratch copy when the real config repo must not be touched:
#
#   HUB_DIR=/tmp/hub WORKSPACE_DIR=/tmp/ws ./test/build-test.sh --configs ...
#
# EXTRA_MODULE_DIR mounts ONE more zephyr module read-only at /torabo-extra and
# appends it to ZMK_EXTRA_MODULES. It exists so a config line can name a snippet
# that is NOT in the working tree -- e.g. the retired reg=1 twins, restored out
# of git history into a scratch directory -- without `git stash` and without
# dirtying the tree:
#
#   mkdir -p /tmp/old/snippets/input-split-listener-reg1 /tmp/old/zephyr
#   git show 46a3c6e:snippets/input-split-listener-reg1/input-split-listener-reg1.overlay \
#       > /tmp/old/snippets/input-split-listener-reg1/input-split-listener-reg1.overlay
#   printf 'name: torabo-old\nbuild:\n  settings:\n    snippet_root: .\n' \
#       > /tmp/old/zephyr/module.yml
#   EXTRA_MODULE_DIR=/tmp/old ./test/build-test.sh --configs test/build-configs.txt
#
# Other flags:
#   ./test/build-test.sh --clean     # remove the workspace
#   ./test/build-test.sh --update    # force `west update` first

set -euo pipefail

TEST_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
MODULE_DIR="$(cd "${TEST_DIR}/.." && pwd)"
HUB_DIR="${HUB_DIR:-$(cd "${MODULE_DIR}/../tako-custom" && pwd)}"
WORKSPACE_DIR="${WORKSPACE_DIR:-${MODULE_DIR}/.zmk-workspace}"
FIRMWARE_DIR="${MODULE_DIR}/firmware"
EXTRA_MODULE_DIR="${EXTRA_MODULE_DIR:-}"
DOCKER_IMAGE="zmkfirmware/zmk-build-arm:stable"

BOARD="bmp_boost"
SHIELD="${SHIELD:-torabo_tsuki_lp_left}"
SIDE="${SHIELD##*_}"   # left | right
# Distribution path: torabo-trackball snippet supplies feature A (overlay+conf)
# from THIS module, so the keyboard body stays unmodified. The macro feature
# (&dmac node + CONFIG_ZMK_DYNAMIC_KEYMAP) comes from the mounted user config's
# keymap/shield .conf here, so we do NOT add torabo-macros (would duplicate the
# node). A pristine-body user would instead add `torabo-macros` too.
SNIPPET="studio-rpc-usb-uart split-central input-trackball input-listener torabo-trackball ${EXTRA_SNIPPET:-}"
EXTRA_BUILD_ARGS="${EXTRA_BUILD_ARGS:-}"

run_docker() { MSYS_NO_PATHCONV=1 MSYS2_ARG_CONV_EXCL="*" docker "$@"; }

FORCE_UPDATE=0
CONFIG_LIST=""
case "${1:-}" in
    --clean) echo "Removing ${WORKSPACE_DIR}"; rm -rf "${WORKSPACE_DIR}"; exit 0 ;;
    --update) FORCE_UPDATE=1 ;;
    --configs) CONFIG_LIST="${2:?--configs needs a file}" ;;
esac

echo "MODULE_DIR = ${MODULE_DIR}"
echo "HUB_DIR    = ${HUB_DIR}"

mkdir -p "${WORKSPACE_DIR}"
rm -rf "${WORKSPACE_DIR}/config"
mkdir -p "${WORKSPACE_DIR}/config"
cp -R "${HUB_DIR}/config/." "${WORKSPACE_DIR}/config/"

WEST_BOOTSTRAP="
        if [ ! -f /workspace/.west/config ]; then
            west init -l /workspace/config
            west update --fetch-opt=--filter=tree:0
        elif [ '${FORCE_UPDATE}' = '1' ]; then
            west update --fetch-opt=--filter=tree:0
        fi
        west zephyr-export
"

# ---------------------------------------------------------------------------
# mode 2: config list
# ---------------------------------------------------------------------------
if [ -n "${CONFIG_LIST}" ]; then
    [ -f "${CONFIG_LIST}" ] || { echo "no such config list: ${CONFIG_LIST}"; exit 1; }
    mkdir -p "${WORKSPACE_DIR}/dts" "${WORKSPACE_DIR}/logs" "${WORKSPACE_DIR}/artifacts"
    cp "${CONFIG_LIST}" "${WORKSPACE_DIR}/build-configs.txt"
    rm -f "${WORKSPACE_DIR}/results.tsv"

    EXTRA_MOUNT=()
    ZMK_MODULES='/hub;/torabo'
    if [ -n "${EXTRA_MODULE_DIR}" ]; then
        EXTRA_MOUNT=(-v "${EXTRA_MODULE_DIR}:/torabo-extra:ro")
        ZMK_MODULES='/hub;/torabo;/torabo-extra'
        echo "EXTRA_MODULE_DIR = ${EXTRA_MODULE_DIR}  (mounted at /torabo-extra)"
    fi

    run_docker run --rm \
        -v "${WORKSPACE_DIR}:/workspace" \
        -v "${HUB_DIR}:/hub:ro" \
        -v "${MODULE_DIR}:/torabo:ro" \
        "${EXTRA_MOUNT[@]}" \
        -w /workspace \
        --entrypoint "" \
        "${DOCKER_IMAGE}" \
        bash -c "
            set -e
            ${WEST_BOOTSTRAP}
            : > /workspace/results.tsv
            while IFS='|' read -r NAME SHIELD_F SNIPS FLAGS; do
                NAME=\$(echo \"\$NAME\" | sed 's/^ *//;s/ *$//')
                case \"\$NAME\" in ''|\\#*) continue ;; esac
                SHIELD_F=\$(echo \"\$SHIELD_F\" | sed 's/^ *//;s/ *$//')
                SNIPS=\$(echo \"\$SNIPS\" | sed 's/^ *//;s/ *$//')
                FLAGS=\$(echo \"\$FLAGS\" | sed 's/^ *//;s/ *\$//')
                BUILD_DIR=/tmp/build-\$NAME
                LOG=/workspace/logs/\$NAME.log
                rm -rf \"\$BUILD_DIR\"
                EXTRA=''
                if [ -n \"\$FLAGS\" ]; then EXTRA=\"-DDTS_EXTRA_CPPFLAGS=\$FLAGS\"; fi
                echo \"=== \$NAME (\$SHIELD_F) ===\"
                set +e
                west build -s zmk/app -d \"\$BUILD_DIR\" -b ${BOARD} -S \"\$SNIPS\" -- \
                    -DSHIELD=\"\$SHIELD_F\" \
                    -DZMK_CONFIG=/workspace/config \
                    -DZMK_EXTRA_MODULES='${ZMK_MODULES}' \
                    \"\$EXTRA\" > \"\$LOG\" 2>&1
                RC=\$?
                set -e
                FLASH=\$(grep -E '^ *FLASH:' \"\$LOG\" | tail -1 | awk '{print \$2\" \"\$3}')
                RAM=\$(grep -E '^ *RAM:' \"\$LOG\" | tail -1 | awk '{print \$2\" \"\$3}')
                if [ \$RC -eq 0 ] && [ -f \"\$BUILD_DIR/zephyr/zmk.uf2\" ]; then
                    ST=OK
                    cp \"\$BUILD_DIR/zephyr/zephyr.dts\" \"/workspace/dts/\$NAME.dts\" || true
                    cp \"\$BUILD_DIR/zephyr/zmk.uf2\" \"/workspace/artifacts/\$NAME.uf2\" || true
                else
                    ST=NG
                    echo \"--- tail of \$LOG ---\"; tail -25 \"\$LOG\"
                fi
                printf '%s\t%s\t%s\t%s\t%s\n' \"\$NAME\" \"\$SHIELD_F\" \"\$ST\" \"\$FLASH\" \"\$RAM\" >> /workspace/results.tsv
                echo \">>> \$ST \$NAME  FLASH=\$FLASH RAM=\$RAM\"
                rm -rf \"\$BUILD_DIR\"
            done < /workspace/build-configs.txt
        "

    echo
    echo "================= RESULTS ================="
    printf '%-34s %-24s %-4s %-14s %s\n' NAME SHIELD ST FLASH RAM
    while IFS=$'\t' read -r n s st f r; do
        printf '%-34s %-24s %-4s %-14s %s\n' "$n" "$s" "$st" "$f" "$r"
    done < "${WORKSPACE_DIR}/results.tsv"
    echo "==========================================="
    echo "devicetrees: ${WORKSPACE_DIR}/dts/   logs: ${WORKSPACE_DIR}/logs/   uf2: ${WORKSPACE_DIR}/artifacts/"
    grep -q -P '\tNG\t' "${WORKSPACE_DIR}/results.tsv" && exit 2
    exit 0
fi

# ---------------------------------------------------------------------------
# mode 1: single build
# ---------------------------------------------------------------------------
echo "SHIELD     = ${SHIELD}"
ART="tb_ext_${SIDE}_central"

run_docker run --rm \
    -v "${WORKSPACE_DIR}:/workspace" \
    -v "${HUB_DIR}:/hub:ro" \
    -v "${MODULE_DIR}:/torabo:ro" \
    -w /workspace \
    --entrypoint "" \
    "${DOCKER_IMAGE}" \
    bash -c "
        set -ex
        ${WEST_BOOTSTRAP}
        BUILD_DIR=/tmp/build-${ART}
        rm -rf \"\${BUILD_DIR}\"
        west build -s zmk/app -d \"\${BUILD_DIR}\" -b ${BOARD} -S \"${SNIPPET}\" -- \
            -DSHIELD=\"${SHIELD}\" \
            -DZMK_CONFIG=/workspace/config \
            -DZMK_EXTRA_MODULES='/hub;/torabo' ${EXTRA_BUILD_ARGS}
        mkdir -p /workspace/artifacts
        if [ -f \"\${BUILD_DIR}/zephyr/zmk.uf2\" ]; then
            cp \"\${BUILD_DIR}/zephyr/zmk.uf2\" \"/workspace/artifacts/${ART}.uf2\"
            echo \">>> OK: ${ART}.uf2\"
        else
            echo '>>> FAIL: no uf2'; exit 2
        fi
    "

mkdir -p "${FIRMWARE_DIR}"
cp -v "${WORKSPACE_DIR}/artifacts/"*.uf2 "${FIRMWARE_DIR}/" 2>/dev/null || true
echo "Done. Firmware in ${FIRMWARE_DIR}/"
