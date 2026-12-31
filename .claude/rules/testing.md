# Testing

Keep `pnpm test` fast, low-friction, and focused on real runtime regressions so it can run locally on every change and
before every merge (`docs/merge-rules.md`) without making a laptop chug.

## Rules

1. **Test behavior at the cheapest honest seam.** Unit-test pure logic, validation, scheduling, and formatting in-process.
   Reserve child processes, full server rigs, and Playwright browsers for a thin integration ring covering real CLI
   wiring, network/OSC/HTTP/TCP seams, and real browser layout or interaction.
2. **Do not test prose or CSS property values.** Do not assert exact sentences or heading lists in `README.md`,
   `docs/`, or skill files, and do not assert stylesheet property values (`stylesheet.value`). Small structural checks
   that catch real drift (such as verifying every CLI `--flag` is documented) are fine.
3. **Do not exhaustively test fakes or manual helper scripts.** Keep compact wire-conformance checks against recorded
   hardware packets so fakes stay honest. Avoid maintaining large unit suites for test doubles or one-off capture
   scripts.
4. **Avoid per-test filesystem churn and real-time sleeps in the default suite.** Share read-only fixtures, inject
   clocks/timers instead of sleeping on wall-clock timeouts, and never copy `src/` to vary a config file.
5. **Keep slow non-app checks out of the default `pnpm test` loop.** Hardware-contract simulations (`pnpm test:contract`),
   skill trace checks (`pnpm test:skill`), and the install/recording script suites (`pnpm test:scripts`) run through
   their own scripts (and in CI's parallel `extra` job) instead of blocking every local test run. Run `pnpm test:scripts`
   locally on macOS whenever changing `scripts/install-*.sh` or `scripts/uninstall-*.sh`.
6. **Reproduce a load flake without saturating the machine.** First make the slow step slow in the test: hold the
   reply, or block the event loop for a set time. Only when that does not show it, load the machine: one copy of the
   test at a time, busy loops on at most half the cores, a `trap` that stops them on exit, and five minutes at most.
   Loops on every core starve every other session on the machine, and their tests can then time out.
