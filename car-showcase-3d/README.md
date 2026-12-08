# GT-R Apex – autós showcase (React + Three.js)

Koncepcióbemutató egy esti autópályán: valós idejű 3D, forgalom, előzések, motorhang, vizsgálati nézetek.
Nem áll kapcsolatban a Nissannal, a Mazdával, a Chevrolettel vagy a Forddal; a védjegyek a tulajdonosaiké.

| Mappa | Mi ez |
|---|---|
| [`v2-realisztikus/`](v2-realisztikus/) | A fő verzió: valódi 3D modellek (GT-R, MX-5, Corvette C8, Mustang), mind ugyanazon az autópályán; autóváltáskor a kamera átsiklik, az új autó előz. |
| [`v1-stilizalt/`](v1-stilizalt/) | Az első, stilizált verzió (procedurális GT-R). |

## Futtatás

Kell hozzá Node.js 20+.

```
cd v2-realisztikus
npm install
npm run dev
```

Majd nyisd meg a kiírt címet (alapból http://127.0.0.1:5174).

## Licencek

A 3D modellek Creative Commons licencűek, a szerzők és a források a [`v2-realisztikus/README.md`](v2-realisztikus/README.md)-ben és az alkalmazás „© MODELS” paneljén vannak.
A GT-R modell **CC BY-NC-SA 4.0** (nem kereskedelmi), ezért a projekt csak nem kereskedelmi célra használható.
