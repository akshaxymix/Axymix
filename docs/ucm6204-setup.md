# UCM6204 Configuration Guide

One-time setup to connect the existing PBX to MagicJack and enable browser calling.

---

## Step 1 — Log into the UCM6204 web interface

Open a browser on your office network and go to:

```
http://<ucm-ip-address>:8089/ucmgui
```

Default credentials are `admin` / `admin` — change these if you haven't already.

---

## Step 2 — Add MagicJack for Business as a SIP trunk

1. Go to **Extension/Trunk → VoIP Trunks → Add**
2. Set **Provider Name**: `MagicJack`
3. Set **Host Name**: the SIP server from your MagicJack for Business account (e.g. `sip.magicjack.com`)
4. Set **Username**: your MagicJack account username
5. Set **Password**: your MagicJack SIP password
6. Set **From Domain**: your MagicJack SIP domain
7. Under **Outbound Caller ID**, enter your MagicJack phone number (e.g. `+13105550100`)
8. Click **Save**, then **Apply Changes**

To verify: after a minute the trunk status should show **Registered**.

---

## Step 3 — Create a SIP extension for each staff member

Repeat for each staff member who needs to make/receive calls.

1. Go to **Extension/Trunk → Extensions → Add**
2. Set **Extension**: choose a number (e.g. `101`, `102`, `103`…)
3. Set **CallerID Name**: the staff member's name
4. Under **SIP Settings → Password**, set a strong password — you will need to enter this in the Axymix admin panel
5. Under **Features**, enable **WebRTC Support** (this allows browser calling)
6. Click **Save**

Write down each pair of **extension number** and **password** — you'll enter them in the Axymix Staff admin page.

---

## Step 4 — Create a ring group for inbound calls

This makes all staff get notified when someone calls the office number.

1. Go to **Call Features → Ring Groups → Add**
2. Set **Ring Group Name**: `All Staff`
3. Set **Strategy**: `Ring All` (rings everyone simultaneously)
4. Add all staff extensions (101, 102, 103…) to the group
5. Set **Ring Timeout**: `30` seconds
6. Set **Destination if No Answer**: voicemail or a specific extension
7. Click **Save**

---

## Step 5 — Create an inbound route

This tells the UCM what to do when someone calls your office number.

1. Go to **Inbound Routes → Add**
2. Set **Trunks**: select the MagicJack trunk you created in Step 2
3. Set **DID Pattern**: your office phone number (or leave blank to match all calls on this trunk)
4. Set **Default Destination**: select the **All Staff** ring group
5. Click **Save**, then **Apply Changes**

---

## Step 6 — Enable WebRTC

1. Go to **Settings → HTTP Server**
2. Make sure **HTTPS** is enabled
3. Note the port (default is `8089`) — this is `UCM_WEBRTC_PORT`
4. The UCM's IP address or hostname is `UCM_HOST`

---

## Step 7 — Add UCM details to the gateway .env

Open `services/gateway/.env` on the server and add:

```
UCM_HOST=<your-ucm-ip-or-hostname>
UCM_WEBRTC_PORT=8089
```

Then restart the gateway:

```bash
docker compose -f docker-compose.prod.yml restart gateway
```

---

## Step 8 — Assign SIP extensions to staff in the admin panel

Once the gateway is restarted:

1. Log into the Axymix admin panel
2. Go to **Staff** → click a staff member
3. Under the SIP Extension section, enter the extension number and password from Step 3
4. Click Save
5. The staff member will now have a phone icon in the admin panel

---

## Step 9 — Configure physical desk phones (Grandstream GXP series)

For each physical phone:

1. Open the phone's web interface (printed on the label underneath)
2. Go to **Accounts → Account 1**
3. Set **SIP Server**: `<ucm-ip-address>`
4. Set **SIP User ID**: the extension number (e.g. `101`)
5. Set **Authenticate Password**: the extension password
6. Set **Display Name**: the staff member's name
7. Click **Save and Apply**

The phone will register to the UCM within 30 seconds. The line LED will go solid green.

---

## How it all works together

```
Customer calls office number
        ↓
MagicJack SIP trunk → UCM6204
        ↓
UCM rings All Staff ring group
      ↙          ↘
Physical phone    Browser (JsSIP in admin panel)
  [whichever answers first gets the call]
        ↓
Staff can transfer to any extension mid-call
```

Outbound calls from the browser always show the office number as caller ID — this is set by the MagicJack trunk configuration in Step 2.
