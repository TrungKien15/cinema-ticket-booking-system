# N3.3 — PostgreSQL `EXPLAIN (ANALYZE, BUFFERS)` Report

- **Generated at:** 2026-12-17T02:51:28.950Z
- **Synthetic scale (inside `BEGIN ... ROLLBACK`):**
  - `cinema_core`: +100 rooms, +10,000 seats, +10,000 showtimes, +10,000 bookings, +20,000 booking_seats
  - `cinema_payment`: +10,000 payments, +15,000 payment_transactions, +10,000 payment_webhook_outbox (9,950 delivered + 50 pending)

## Summary Comparison (With Index vs Forced Seq Scan)

| ID | DB | Query | Index Used | Plan (Indexed) | Indexed (ms) | Plan (Seq Forced) | Seq Scan (ms) | Speedup |
| :--- | :--- | :--- | :--- | :--- | ---: | :--- | ---: | ---: |
| C1 | `cinema_core` | Showtimes list filtered by status + format + starts_at | `idx_showtimes_status_format_starts` | `Index Scan using idx_showtimes_status_format_starts on showtimes` | 0.080 | `Seq Scan on showtimes` | 1.630 | 20.38x |
| C2 | `cinema_core` | Showtimes filtered by cinema_id + starts_at | `idx_showtimes_cinema_starts` | `Index Scan using idx_showtimes_cinema_starts on showtimes` | 0.081 | `Seq Scan on showtimes` | 3.316 | 40.94x |
| C3 | `cinema_core` | Active seat status for a showtime (booked + valid holds) | `idx_booking_seats_active_unique, bookings_pkey` | `Index Scan using idx_booking_seats_active_unique on booking_seats` | 0.046 | `Seq Scan on bookings` | 3.050 | 66.3x |
| C4 | `cinema_core` | Room seats ordered by row_label, seat_number | `idx_seats_room_type` | `Bitmap Heap Scan on seats` | 0.060 | `Seq Scan on seats` | 1.083 | 18.05x |
| C5 | `cinema_core` | Booking lookup by booking_code | `bookings_booking_code_unique` | `Index Scan using bookings_booking_code_unique on bookings` | 0.026 | `Seq Scan on bookings` | 1.034 | 39.77x |
| P1 | `cinema_payment` | Payment lookup by booking_id | `payments_booking_id_unique` | `Index Scan using payments_booking_id_unique on payments` | 0.033 | `Seq Scan on payments` | 0.676 | 20.48x |
| P2 | `cinema_payment` | Pending webhook outbox polling (partial index) | `payment_webhook_outbox_pending` | `Index Scan using payment_webhook_outbox_pending on payment_webhook_outbox` | 0.035 | `Seq Scan on payment_webhook_outbox` | 1.152 | 32.91x |
| P3 | `cinema_payment` | Transaction history by payment_id ordered by created_at | `payment_transactions_payment_id_created_at_index` | `Index Scan using payment_transactions_payment_id_created_at_index on payment_transactions` | 0.050 | `Seq Scan on payment_transactions` | 2.006 | 40.12x |

## Rollback Integrity Verification

- `cinema_core` before: `{"rooms":3,"seats":163,"showtimes":4,"bookings":0,"booking_seats":0}`
- `cinema_core` after `ROLLBACK`: `{"rooms":3,"seats":163,"showtimes":4,"bookings":0,"booking_seats":0}`
- `cinema_payment` before: `{"payments":1,"payment_transactions":2,"payment_webhook_outbox":0}`
- `cinema_payment` after `ROLLBACK`: `{"payments":1,"payment_transactions":2,"payment_webhook_outbox":0}`

## Raw Query Plans

### C1 — Showtimes list filtered by status + format + starts_at (`cinema_core`)

- **Target index:** `idx_showtimes_status_format_starts`
- **With index:** 0.080 ms (`shared hit=9`)
- **Seq Scan forced:** 1.630 ms (`shared hit=364`)

```sql
SELECT s.id, s.movie_id, s.cinema_id, s.room_id, s.format, s.starts_at, s.ends_at, s.base_price_vnd, s.status
          FROM showtimes s
          WHERE s.status = 'on_sale'
            AND s.format = '2D'
            AND s.starts_at >= NOW()
          ORDER BY s.starts_at ASC
          LIMIT 20
```

**With Index:**
```text
Limit  (cost=0.29..41.44 rows=20 width=96) (actual time=0.044..0.057 rows=20 loops=1)
  Buffers: shared hit=9
  ->  Index Scan using idx_showtimes_status_format_starts on showtimes s  (cost=0.29..782.13 rows=380 width=96) (actual time=0.043..0.054 rows=20 loops=1)
        Index Cond: (((status)::text = 'on_sale'::text) AND ((format)::text = '2D'::text) AND (starts_at >= now()))
        Buffers: shared hit=9
Planning Time: 0.115 ms
Execution Time: 0.080 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Limit  (cost=574.19..574.24 rows=20 width=96) (actual time=1.598..1.601 rows=20 loops=1)
  Buffers: shared hit=364
  ->  Sort  (cost=574.19..575.14 rows=380 width=96) (actual time=1.597..1.598 rows=20 loops=1)
        Sort Key: starts_at
        Sort Method: top-N heapsort  Memory: 27kB
        Buffers: shared hit=364
        ->  Seq Scan on showtimes s  (cost=0.00..564.08 rows=380 width=96) (actual time=0.007..1.460 rows=380 loops=1)
              Filter: (((status)::text = 'on_sale'::text) AND ((format)::text = '2D'::text) AND (starts_at >= now()))
              Rows Removed by Filter: 9624
              Buffers: shared hit=364
Planning Time: 0.063 ms
Execution Time: 1.630 ms
```

### C2 — Showtimes filtered by cinema_id + starts_at (`cinema_core`)

- **Target index:** `idx_showtimes_cinema_starts`
- **With index:** 0.081 ms (`shared hit=4`)
- **Seq Scan forced:** 3.316 ms (`shared hit=364`)

```sql
SELECT s.id, s.movie_id, s.room_id, s.format, s.starts_at, s.base_price_vnd, s.status
          FROM showtimes s
          WHERE s.cinema_id = $1
            AND s.starts_at >= NOW()
          ORDER BY s.starts_at ASC
          LIMIT 20
```

**With Index:**
```text
Limit  (cost=0.29..8.54 rows=20 width=72) (actual time=0.042..0.057 rows=20 loops=1)
  Buffers: shared hit=4
  ->  Index Scan using idx_showtimes_cinema_starts on showtimes s  (cost=0.29..1563.90 rows=3790 width=72) (actual time=0.041..0.053 rows=20 loops=1)
        Index Cond: ((cinema_id = '11111111-1111-4111-8111-111111111101'::uuid) AND (starts_at >= now()))
        Buffers: shared hit=4
Planning Time: 0.113 ms
Execution Time: 0.081 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Limit  (cost=639.92..639.97 rows=20 width=72) (actual time=3.271..3.275 rows=20 loops=1)
  Buffers: shared hit=364
  ->  Sort  (cost=639.92..649.40 rows=3790 width=72) (actual time=3.270..3.271 rows=20 loops=1)
        Sort Key: starts_at
        Sort Method: top-N heapsort  Memory: 27kB
        Buffers: shared hit=364
        ->  Seq Scan on showtimes s  (cost=0.00..539.07 rows=3790 width=72) (actual time=0.015..1.990 rows=3789 loops=1)
              Filter: ((cinema_id = '11111111-1111-4111-8111-111111111101'::uuid) AND (starts_at >= now()))
              Rows Removed by Filter: 6215
              Buffers: shared hit=364
Planning Time: 0.131 ms
Execution Time: 3.316 ms
```

### C3 — Active seat status for a showtime (booked + valid holds) (`cinema_core`)

- **Target index:** `idx_booking_seats_showtime_status / idx_booking_seats_active_unique`
- **With index:** 0.046 ms (`shared hit=9`)
- **Seq Scan forced:** 3.050 ms (`shared hit=541`)

```sql
SELECT bs.seat_id, bs.status, b.booking_code, b.hold_token
          FROM booking_seats bs
          JOIN bookings b ON b.id = bs.booking_id
          WHERE bs.showtime_id = $1
            AND (bs.status = 'booked' OR (bs.status = 'held' AND b.hold_expires_at > NOW()))
```

**With Index:**
```text
Nested Loop  (cost=0.57..26.72 rows=2 width=183) (actual time=0.024..0.028 rows=2 loops=1)
  Buffers: shared hit=9
  ->  Index Scan using idx_booking_seats_active_unique on booking_seats bs  (cost=0.29..10.07 rows=2 width=38) (actual time=0.013..0.014 rows=2 loops=1)
        Index Cond: (showtime_id = 'c523d832-2635-4500-9e3e-a29e835f67a7'::uuid)
        Buffers: shared hit=3
  ->  Index Scan using bookings_pkey on bookings b  (cost=0.29..8.31 rows=1 width=185) (actual time=0.005..0.005 rows=1 loops=2)
        Index Cond: (id = bs.booking_id)
        Filter: (((bs.status)::text = 'booked'::text) OR (((bs.status)::text = 'held'::text) AND (hold_expires_at > now())))
        Buffers: shared hit=6
Planning:
  Buffers: shared hit=12
Planning Time: 0.261 ms
Execution Time: 0.046 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Hash Join  (cost=658.02..1041.07 rows=2 width=183) (actual time=2.275..3.027 rows=2 loops=1)
  Hash Cond: (b.id = bs.booking_id)
  Join Filter: (((bs.status)::text = 'booked'::text) OR (((bs.status)::text = 'held'::text) AND (b.hold_expires_at > now())))
  Buffers: shared hit=541
  ->  Seq Scan on bookings b  (cost=0.00..333.00 rows=10000 width=185) (actual time=0.005..0.754 rows=10000 loops=1)
        Buffers: shared hit=233
  ->  Hash  (cost=658.00..658.00 rows=2 width=38) (actual time=1.521..1.522 rows=2 loops=1)
        Buckets: 1024  Batches: 1  Memory Usage: 9kB
        Buffers: shared hit=308
        ->  Seq Scan on booking_seats bs  (cost=0.00..658.00 rows=2 width=38) (actual time=1.166..1.512 rows=2 loops=1)
              Filter: ((showtime_id = 'c523d832-2635-4500-9e3e-a29e835f67a7'::uuid) AND (((status)::text = 'booked'::text) OR ((status)::text = 'held'::text)))
              Rows Removed by Filter: 19998
              Buffers: shared hit=308
Planning:
  Buffers: shared hit=12
Planning Time: 0.235 ms
Execution Time: 3.050 ms
```

### C4 — Room seats ordered by row_label, seat_number (`cinema_core`)

- **Target index:** `uq_seats_room_pos`
- **With index:** 0.060 ms (`shared hit=3`)
- **Seq Scan forced:** 1.083 ms (`shared hit=249`)

```sql
SELECT id, row_label, seat_number, seat_code, seat_type
          FROM seats
          WHERE room_id = $1
            AND is_active = true
          ORDER BY row_label ASC, seat_number ASC
```

**With Index:**
```text
Sort  (cost=137.72..137.86 rows=54 width=33) (actual time=0.032..0.035 rows=44 loops=1)
  Sort Key: row_label, seat_number
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=3
  ->  Bitmap Heap Scan on seats  (cost=4.70..136.17 rows=54 width=33) (actual time=0.011..0.016 rows=44 loops=1)
        Recheck Cond: (room_id = '33333333-3333-4333-8333-333333333301'::uuid)
        Filter: is_active
        Heap Blocks: exact=1
        Buffers: shared hit=3
        ->  Bitmap Index Scan on idx_seats_room_type  (cost=0.00..4.69 rows=54 width=0) (actual time=0.005..0.006 rows=44 loops=1)
              Index Cond: (room_id = '33333333-3333-4333-8333-333333333301'::uuid)
              Buffers: shared hit=2
Planning Time: 0.052 ms
Execution Time: 0.060 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Sort  (cost=377.59..377.73 rows=54 width=33) (actual time=1.056..1.058 rows=44 loops=1)
  Sort Key: row_label, seat_number
  Sort Method: quicksort  Memory: 27kB
  Buffers: shared hit=249
  ->  Seq Scan on seats  (cost=0.00..376.04 rows=54 width=33) (actual time=0.009..1.024 rows=44 loops=1)
        Filter: (is_active AND (room_id = '33333333-3333-4333-8333-333333333301'::uuid))
        Rows Removed by Filter: 10119
        Buffers: shared hit=249
Planning Time: 0.068 ms
Execution Time: 1.083 ms
```

### C5 — Booking lookup by booking_code (`cinema_core`)

- **Target index:** `bookings_booking_code_unique`
- **With index:** 0.026 ms (`shared hit=3`)
- **Seq Scan forced:** 1.034 ms (`shared hit=233`)

```sql
SELECT b.id, b.booking_code, b.showtime_id, b.cinema_id, b.status, b.total_amount_vnd
          FROM bookings b
          WHERE b.booking_code = $1
```

**With Index:**
```text
Index Scan using bookings_booking_code_unique on bookings b  (cost=0.29..8.30 rows=1 width=76) (actual time=0.016..0.016 rows=1 loops=1)
  Index Cond: ((booking_code)::text = 'PERF0000005000'::text)
  Buffers: shared hit=3
Planning Time: 0.031 ms
Execution Time: 0.026 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Seq Scan on bookings b  (cost=0.00..358.00 rows=1 width=76) (actual time=0.503..1.027 rows=1 loops=1)
  Filter: ((booking_code)::text = 'PERF0000005000'::text)
  Rows Removed by Filter: 9999
  Buffers: shared hit=233
Planning Time: 0.032 ms
Execution Time: 1.034 ms
```

### P1 — Payment lookup by booking_id (`cinema_payment`)

- **Target index:** `payments_booking_id_unique`
- **With index:** 0.033 ms (`shared hit=3`)
- **Seq Scan forced:** 0.676 ms (`shared hit=124`)

```sql
SELECT id, booking_id, amount_vnd, status, expires_at
          FROM payments
          WHERE booking_id = $1
```

**With Index:**
```text
Index Scan using payments_booking_id_unique on payments  (cost=0.29..8.30 rows=1 width=53) (actual time=0.020..0.021 rows=1 loops=1)
  Index Cond: (booking_id = '946fc9e2-e98a-4455-a8f4-d6cb67843c15'::uuid)
  Buffers: shared hit=3
Planning Time: 0.049 ms
Execution Time: 0.033 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Seq Scan on payments  (cost=0.00..249.01 rows=1 width=53) (actual time=0.314..0.668 rows=1 loops=1)
  Filter: (booking_id = '946fc9e2-e98a-4455-a8f4-d6cb67843c15'::uuid)
  Rows Removed by Filter: 10000
  Buffers: shared hit=124
Planning Time: 0.043 ms
Execution Time: 0.676 ms
```

### P2 — Pending webhook outbox polling (partial index) (`cinema_payment`)

- **Target index:** `payment_webhook_outbox_pending`
- **With index:** 0.035 ms (`shared hit=3`)
- **Seq Scan forced:** 1.152 ms (`shared hit=294`)

```sql
SELECT id, payload, attempts
          FROM payment_webhook_outbox
          WHERE delivered_at IS NULL
            AND failed_at IS NULL
          ORDER BY next_attempt_at ASC, id ASC
          LIMIT 20
```

**With Index:**
```text
Limit  (cost=0.14..37.66 rows=20 width=174) (actual time=0.016..0.022 rows=20 loops=1)
  Buffers: shared hit=3
  ->  Index Scan using payment_webhook_outbox_pending on payment_webhook_outbox  (cost=0.14..93.95 rows=50 width=174) (actual time=0.016..0.020 rows=20 loops=1)
        Buffers: shared hit=3
Planning Time: 0.042 ms
Execution Time: 0.035 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Limit  (cost=395.33..395.38 rows=20 width=174) (actual time=1.129..1.132 rows=20 loops=1)
  Buffers: shared hit=294
  ->  Sort  (cost=395.33..395.46 rows=50 width=174) (actual time=1.128..1.129 rows=20 loops=1)
        Sort Key: next_attempt_at, id
        Sort Method: top-N heapsort  Memory: 30kB
        Buffers: shared hit=294
        ->  Seq Scan on payment_webhook_outbox  (cost=0.00..394.00 rows=50 width=174) (actual time=1.093..1.102 rows=50 loops=1)
              Filter: ((delivered_at IS NULL) AND (failed_at IS NULL))
              Rows Removed by Filter: 9950
              Buffers: shared hit=294
Planning Time: 0.042 ms
Execution Time: 1.152 ms
```

### P3 — Transaction history by payment_id ordered by created_at (`cinema_payment`)

- **Target index:** `payment_transactions_payment_id_created_at_index`
- **With index:** 0.050 ms (`shared hit=4`)
- **Seq Scan forced:** 2.006 ms (`shared hit=236`)

```sql
SELECT id, kind, status, amount_vnd, method, failure_code, created_at
          FROM payment_transactions
          WHERE payment_id = $1
          ORDER BY created_at ASC
```

**With Index:**
```text
Index Scan using payment_transactions_payment_id_created_at_index on payment_transactions  (cost=0.29..8.30 rows=1 width=63) (actual time=0.027..0.030 rows=2 loops=1)
  Index Cond: (payment_id = '3f61654f-20d6-4907-910a-752db2ddbc41'::uuid)
  Buffers: shared hit=4
Planning Time: 0.100 ms
Execution Time: 0.050 ms
```

**Forced Seq Scan (`enable_indexscan = off`, `enable_bitmapscan = off`, `enable_indexonlyscan = off`):**
```text
Sort  (cost=423.53..423.54 rows=1 width=63) (actual time=1.976..1.977 rows=2 loops=1)
  Sort Key: created_at
  Sort Method: quicksort  Memory: 25kB
  Buffers: shared hit=236
  ->  Seq Scan on payment_transactions  (cost=0.00..423.52 rows=1 width=63) (actual time=0.386..1.955 rows=2 loops=1)
        Filter: (payment_id = '3f61654f-20d6-4907-910a-752db2ddbc41'::uuid)
        Rows Removed by Filter: 15000
        Buffers: shared hit=236
Planning Time: 0.089 ms
Execution Time: 2.006 ms
```

