# Three-Minute Demo Script

Before you start: open the deployed site, go to `/dashboard`, and press **Reset demo data** so the numbers match this script. Use a laptop at 1440 px or wider. Everything below is real application behavior on synthetic data.

---

### 0:00–0:25 · The problem

*(Landing page, top.)*

> "Reuse nonprofits collect donated wheelchairs and walkers, but matching them is hard. A chair has to support the person's weight, and the seat must be within an inch of what they need. Most exchanges go first-come, first-served, so an early request can take the only item that fits someone later in line."

*(On the preview board, **First-come, first-served** is selected.)*

> "Here are six people and five items. First-come fills **4 of 6**. L.W. is urgent and needs a 17-inch chair, but D.P., who could use any chair, took the only one that fits her. G.T. needs a 320-pound rating, but M.K. took the only rollator."

### 0:25–0:55 · The solution

*(Click **MobilityRelay** on the board.)*

> "MobilityRelay solves the whole list at once. Same items, same people: **5 of 6**, and the urgent request is filled. D.P. still gets a chair, just a different one."

*(Click **Explore live demo**. On the dashboard:)*

> "This is the coordinator app, running on a fictional organization with synthetic data. Every number is computed live. On today's queue, first-come would fill **26 of 40** requests; MobilityRelay fills **29**, and **6 of 6** urgent requests instead of 2."

### 0:55–1:40 · Live algorithm

*(Go to **Matching** and click **Run matching**.)*

> "One click builds a score table for 33 approved items against 40 verified requests, blocks every pair that breaks a hard rule, and solves it with the Hungarian algorithm in a few milliseconds."

*(Click the first proposal, **RQ-2038 F.W.**)*

> "Every proposal is explained: each hard requirement checked against current data, the exact score terms (urgency, waiting time, distance, seat fit), and who else could have used this item."

*(Click **RQ-2002 L.W.** in the matching pool, then scroll the right panel to **Assignment Impact Explorer**.)*

> "If I want to override the plan, the Impact Explorer shows the consequences first: how many fewer people are helped, and whether I'd take the *only* compatible item from someone else."

### 1:40–2:15 · Evidence

*(Go to **Compare methods**.)*

> "Same input, both methods, every assignment listed side by side, with strengths and limitations of each."

*(Go to **Evidence lab** and click **Reproduce**.)*

> "This reruns our 200-scenario experiment from fixed seeds, right in the browser. It matches the published numbers exactly: 20.60 to 21.05 requests filled, urgent coverage from 64.8% to 91.8%, never worse in any scenario. These are simulations, and the page says so."

### 2:15–2:45 · Working workflow

*(Go to **Inventory**, click **Show them** on the pending banner, then **Inspect** on EQ-1006 and **Approve for matching**.)*

> "Nothing is matched until staff approve it."

*(Go to **Matching**, click **Rerun matching**, select a proposal, and click **Approve assignment**.)*

*(Go to **Handoffs** → **2. Coordinator approved** → **Reserve pickup** → **Reserve**, then tab **3. Reserved** → **Confirm handed off**.)*

> "The item is held from the moment it's approved, so it can never be promised to two people. Reservations expire automatically, and every step is in the audit trail."

### 2:45–3:00 · Significance

> "MobilityRelay turns a first-come queue into an explainable, globally optimal allocation, with people approving every decision. It's tested against brute force and the original prototype. Its limits are straight-line distances and simulated evidence. Next, we want to pilot it with a Charlotte-area reuse organization."

---

**If something goes wrong:** press **Reset demo data** (top bar) and start from the dashboard. Data lives only in that browser.
