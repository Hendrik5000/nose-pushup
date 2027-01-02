# Native Körpermaße: actual unsaved measurement proof

Extend the sleep comparison proof from 15 to 16 screenshot pairs only after the previous run succeeds. Preserve all exact source, account, offline, no-write, provider and hash checks.

- Native opens Körpermaße from Tools, identifies the exact editable circumference field, proves the empty unsaved input disables save, enters 82 cm, verifies save would be enabled, captures the actual modal and closes/reopens without saving. The initial empty state must return.
- Web opens the same actual dialog, uses its existing 80 cm default, enters 82 cm, verifies the save control and captures the real screen. On reopening without saving the 80 cm default must return and the synthetic body-list localStorage remains unchanged.
- The difference is deliberate: Native never silently assumes an unsaved measurement. Neither surface writes a measurement in this proof. No real health data, network provider request or production account is used.
- Local 18 guarded Python scenarios and Web fixture TypeScript syntax passed. No device claim before the strict workflow captures it; actual chart/store/undo tests remain separate.
