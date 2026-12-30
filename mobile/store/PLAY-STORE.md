# Katta Interiors: Google Play par daalne ka tareeka

Pehle website par "Delete account" page live hona chahiye: https://www.kattainterior.in/delete-account

## 1. Developer account

https://play.google.com/console par banayein. Fees ek baar US$25, aur sarkari ID se pehchaan verify hoti hai.

- **Organization account** (dukaan ke naam se): business ke kaagaz maange ja sakte hain.
- **Personal account**: app sabke liye kholne se pehle kam se kam **12 logon** ko **14 din lagataar** test karna hota hai.

## 2. Nayi app banayein (Create app)

| Sawaal | Jawaab |
|---|---|
| App name | Katta Interiors |
| Default language | English (India) |
| App or game | App |
| Free or paid | Free |

## 3. Store listing (copy karke daalein)

**App name**

```
Katta Interiors
```

**Short description**

```
Locks, lights, laminates, fans and fittings for your home, with free delivery.
```

**Full description**

```
Finish your home from one shop. Katta Interiors in Jaipur brings interior and construction materials to your phone, with free delivery on every order.

WHAT YOU CAN BUY
• Door locks and digital locks
• Lights, fans, switches and accessories
• Laminates, louvers and wall panels
• Hinges, drawer systems and kitchen fittings
• Pipes, plumbing fittings and adhesives

EASY TO USE
• Search in English or with everyday Hindi words such as "kabja"
• Filter by brand, category and price
• Save products to your wishlist
• Follow your orders in your account
• Mark your delivery spot on a map, if you like
• Ask us anything on WhatsApp

PAYMENT
Pay by UPI when your order is delivered. The payment choices for your order are shown at checkout.

RETURNS
Eligible unused items can be returned within 2 days of delivery. Some products, such as laminates, wall panels, doorskins and digital locks, are excluded. See the Returns page in the app for details.

Questions? Message us on WhatsApp at +91 80057 08058.
```

**Pictures** (isi folder mein)

- App icon: `icon-512.png`
- Feature graphic: `feature-graphic-1024x500.png`
- Phone screenshots: `screenshot-1-home.png` se `screenshot-5-ideas.png` tak

**Category:** Shopping. **Website:** https://www.kattainterior.in. **Phone:** +91 80057 08058. **Email:** wo email dein jo aap roz dekhte hain; ye sabko dikhega.

## 4. App content ke sawaal

| Sawaal | Jawaab |
|---|---|
| Privacy policy | https://www.kattainterior.in/privacy-policy |
| Ads | No |
| App access | "All or some functionality is restricted". Google ke liye ek alag **customer** account banakar uska email aur password yahan dein. Admin account kabhi na dein. |
| Target audience | 18 and over |
| News, government, health, financial features | No |
| Content rating | Category "All other app types". Hinsa, juaa, ashleel cheezein: No. Sawaal aaye ki log review likh sakte hain: Yes. |

### Data safety

- Collects user data: **Yes**
- Encrypted in transit: **Yes**
- Account creation: email and password, and Google sign-in
- Delete account URL: `https://www.kattainterior.in/delete-account`

| Data | Collected | Zaroori ya marzi se | Kis liye |
|---|---|---|---|
| Name, email address, user IDs | Yes | Zaroori (order ke liye) | App functionality, account management |
| Address, phone number | Yes | Zaroori (order ke liye) | App functionality |
| Precise and approximate location | Yes | Marzi se | App functionality (delivery) |
| Purchase history | Yes | Zaroori (order ke liye) | App functionality |
| Other user-generated content (reviews) | Yes | Marzi se | App functionality |
| Photos | Yes | Marzi se | App functionality (sirf staff product photo daalte hain) |

Shared with other companies: jo kaam sirf aapki taraf se karte hain (jaise hosting) wo "sharing" nahi gine jaate. Customer map par jagah chune to uska pata OpenStreetMap se poocha jaata hai. Ye customer khud shuru karta hai aur privacy policy mein likha hai. Form ke jawaab aapki zimmedari hain, isliye bhejne se pehle ek baar padh lein. Online payment (Razorpay) chalu karein to ye form dobara dekhein.

## 5. File upload

Personal account: **Testing > Closed testing**. Organization account: pehle **Internal testing**, phir **Production**.

1. **Create new release** dabayein aur Play App Signing on rakhein.
2. `app-release.aab` upload karein.
3. Release notes: `First version of the Katta Interiors app.`
4. **Save**, phir **Review release**, phir bhej dein.

Upload ke baad app ka ID `com.kattainterior.app` kabhi badal nahi sakta.
