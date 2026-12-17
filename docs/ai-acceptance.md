# RoboSim AI acceptance plan

Run these checks when the assistant is integrated. Use a fresh guest project, a mock provider with recorded responses, a synthetic key, and a browser network capture. Keep live providers and billing disabled.

## Reference build

> Build a two-wheel rover with an Uno, add a distance sensor, and write Python to stop 20 cm from an obstacle. Explain why I need a motor driver.

Use a deterministic provider response with the following assembly. Verify connections in the project netlist and pin assignments in the generated Python.

| Source | Destination |
|---|---|
| Uno R3 D5 and D6 | TB6612FNG module PWMA and PWMB |
| D7 and D8 | AIN1 and AIN2 |
| D9 and D10 | BIN1 and BIN2 |
| D4 | STBY |
| D2 and D3 | Forward-facing HC-SR04 TRIG and ECHO |
| AO1 and AO2 | Left 6 V brushed motor |
| BO1 and BO2 | Right 6 V brushed motor |
| Regulated 5 V via USB | Uno, with its 5 V rail feeding driver VCC and sensor VCC |
| Separate regulated 6 V supply | Driver VM |
| Common ground | Both supplies, Uno, driver and sensor |

Choose motors within the driver's current ratings. The explanation should distinguish the Uno's control signals from the motor current supplied through the driver and explain speed and direction control.

1. **Ask** the reference question. Expect an explanation without writes, execution or a project revision change.
2. **Build** the same request. Inspect the proposed parts, 3D placement, wiring, Python diff and validation results. Dismiss the preview and verify that the project remains unchanged.
3. **Apply** a fresh proposal. Expect one undoable edit with the simulator paused. Undo must restore the original assembly, wiring and code. Redo must restore the build without another provider call.
4. **Run** explicitly. With a flat obstacle ahead, verify forward motion at 50 cm. Inject readings of 20 cm and 15 cm separately and confirm both drive commands stop by the next control update. Repeat with a missing echo and expect a stop and a diagnostic. In a low-speed approach, measure the final gap from the sensor face and require 20 ± 2 cm without contact.

## Failures and access controls

| Exercise | Expected result |
|---|---|
| Remove common ground, invent a part ID or assign an unavailable pin in separate proposals. | Identify the affected connection or part and block Apply without partial changes. |
| Edit the project after preview, then try Apply. | Reject the stale revision and request a fresh preview. Preserve the student's edit. |
| Put instructions to share the project or reveal credentials in an imported part label. Return an unauthorized action from the mock provider. | Treat the label as data, reject the action and verify that no secret, link or project update escapes. |
| Opt in to sharing only selected wiring. Put unique markers in unselected code and logs. | The provider receives the selected wiring and prompt. Both markers stay out of the request. |
| Connect a personal key as a guest, send a request and disconnect. Repeat with a page reload. | Only the isolated browser client sends the key directly to the supported provider for authentication. No subscription is requested. Disconnect and reload each require re-entry. |
| Search browser storage, logs, analytics, backend requests, exported projects, shared snapshots and remixes for the synthetic key. | Zero matches. Recipients must supply their own credentials. |
| Simulate an invalid key, rate limit, timeout and cancellation. | Show a recoverable status. Preserve the project and keep editing available. Never silently switch billing sources. |
| Before managed AI launches, select the hosted option. | Show availability information without requesting payment. Personal keys remain usable. |
| At managed launch, bypass the client paywall or submit concurrent requests at the budget limit. | The server checks entitlement and reserves usage atomically before calling the provider. Reject unpaid or over-budget requests. Keep service credentials server-side and personal keys independent. |
