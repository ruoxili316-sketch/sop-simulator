# Vehicle S&OP Simulator

Explore how demand changes, parts shortages and logistics constraints affect vehicle production, customer deliveries and financial performance over a rolling 12-month horizon.

## Run locally

Download or clone this repository and open [index.html](index.html) in a browser. Keep [styles.css](styles.css) and [app.js](app.js) in the same folder. No server, installation or build step is required. Changes are held in memory and reloading restores the defaults.

## Try a supply disruption

1. Select the first month and add an **Inbound logistics disruption** for the battery pack. Set the cut to 30% for three months.
2. In the management decision center, add **Expedited inbound freight** for the same supplier and months. Enter 33 extra units per month.
3. Compare closing backlog across **Baseline**, **With challenges** and **After responses**. Inspect each plan to see the component balances.
4. Click the underlined financial amounts to trace the formulas and monthly inputs. Under the example rates, the response avoids a peak backlog of 39 vehicles and improves 12-month contribution by $69,610 compared with taking no action.

## How the model works

The default plan starts with 100 new orders per month, assembly capacity of 105 and outbound capacity of 110. Opening stock and safety targets are 10 finished vehicles and 20 units of each part. Each vehicle needs one battery pack, drive motor, inverter, body shell, seat set and brake kit.

- Baseline edits affect all three plans. Edits apply to the selected month unless copied forward.
- Challenges change demand, capacity or safety targets. Overlapping percentages multiply before rounding to whole units. Management responses add capacity or raise inventory targets in the third plan only.
- Orders due include prior backlog. Required production covers orders and the finished vehicle target after deducting opening vehicles.
- Receipts cover planned production and component targets after deducting opening parts, subject to supplier and inbound limits. All receipts are usable that month.
- Production is limited by the required build, assembly capacity and complete sets of parts. Deliveries are limited by orders due, available vehicles and outbound capacity.
- Each plan carries unused stock and unfilled orders forward independently. **Advance one month** closes the first month using the managed outcome for all three plans and repeats the final baseline inputs in the new month.

## Financial assumptions

All prices and rates are editable USD examples. Net contribution equals revenue on deliveries less standard delivered cost, inventory carrying costs, backlog charges and response premiums. Carrying cost uses average opening and closing inventory value. Premiums apply only to extra capacity used. Outstanding orders remain open until delivered.

The model assumes a single vehicle type, same-month replenishment and no yield losses. It excludes fixed overhead, taxes, cancellations and implementation costs.
