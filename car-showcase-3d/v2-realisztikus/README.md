# GT-R Apex – realisztikus verzió (v2)

Koncepcióbemutató, nem áll kapcsolatban a Nissannal.

```
npm install
npm run dev      # http://127.0.0.1:5174
npm run build
```

## Mi más, mint a v1

| Terület | v2 |
|---|---|
| Forgalom | IDM követési modell + MOBIL sávváltás (biztonsági és ösztönző feltétel, jobbratartás, udvariasság). Minden autó előbb indexel, újra ellenőriz, majd minimum-rándulású (kvintikus) pályán vált sávot. Féklámpa a valós lassulásból, harmadik féklámpa, gyorsabb autók érkeznek hátulról. |
| Forgalmi autók | Valódi autós keresztmetszet (küszöb, oldalfal, vállél, befelé dőlő üvegház, tetőív), kivágott kerékívek, gumiprofil, küllős felni, tükör, rendszám, körbefutó lámpák, kamion pótkocsival. |
| GT-R | Index (első, tükör-ismétlő, hátsó), féklámpa és harmadik féklámpa, fényszóró-villantás, bólintás fékezéskor és gyorsításkor, metálfény-flitter a lakk alatt, valós árnyék. |
| Lámpanézet | Elöl: 2× reflektorvillantás, majd index. Hátul: 2× fékpulzus, index, majd tartott fék (valós időben, nem lassítva). |
| Környezet | Procedurális kék óra: felhők, csillagok, hold, ködös hegygerincek, városfény a horizonton; ugyanez az ég látszik a környezeti reflexióban. Felhőkarcolók villogó légi jelzőfénnyel. Esőáztatta aszfalt valódi, elmosott tükröződéssel és tócsákkal. |
| Utómunka | Közeli nézetekben mélységélesség és ambient occlusion, finom filmszemcse, sebességfüggő FOV, követő kamera tehetetlenséggel. |
| Hang | V6 felharmonikusok, 7 fokozatú DCT (fordulat a sebességből és az áttételekből), turbó felfutás, lefúvatás, váltási gyújtáskimaradás, gumizúgás, v²-es szél, sztereó előzési suhogás. |
| Teljesítmény | PerformanceMonitor: előbb felbontást csökkent, utána kikapcsolja a tükröződő utat és az AO-t. |

## Négy autó ugyanazon az autópályán

GT-R, MX-5 (ND), Corvette C8 és Mustang GT: mind ugyanabban a forgalmi modellben halad (IDM + MOBIL). A jobb oldali választóban látszik, melyik autó milyen messze van (+ = előttünk).

Autóváltáskor:
1. A világ az új autóhoz igazodik, a kamera pedig ugyanazon az úton átsiklik hozzá (nincs vágás).
2. Ha az új autó nem látszik (messze elöl, vagy a kamera mögött), észrevétlenül egy szabad sávba kerül kb. 20–30 m-rel az addig követett autó mögé.
3. Az új autó felgyorsít, és megelőzi azt az autót. A megelőzött autó visszavesz és lehúzódik jobbra, a lassabb forgalom is félreáll.

A felső sáv, a cím, az adatok, a fokozatok és a motorhang (hengerszám, áttételek) mindig az aktív autóé. A részegység-vizsgálat (piktogramos dokk, 1–6 billentyű) a GT-R-hez tartozik.

## 3D modellek és licencek

| Autó | Modell | Szerző | Licenc | Honnan |
|---|---|---|---|---|
| GT-R | [2013 Nissan GT-R Black Edition Coupe](https://sketchfab.com/3d-models/2013-nissan-gt-r-black-edition-coupe-60666625029a461b93d202fe9512a389) | [Ddiaz Design](https://sketchfab.com/ddiaz-design) | [CC BY-NC-SA 4.0](https://creativecommons.org/licenses/by-nc-sa/4.0/) | github.com/kunalshigam/nissan-gtr-story |
| MX-5 | [2016 Mazda MX-5 Miata](https://sketchfab.com/3d-models/2016-mazda-mx-5-miata-922ff6fec90340ed8cf5aabe38dd1ad2) | [Galaxy Car Showroom](https://sketchfab.com/adrianaflak09) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | github.com/damon-croxton/car-configurator |
| C8 | [2019 Chevrolet Corvette C8 Stingray](https://sketchfab.com/3d-models/2019-chevrolet-corvette-c8-stingray-790c40ccff6843eab0b7b4bd18421ff8) | [Hari](https://sketchfab.com/Hari31) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | github.com/zymantas-dev/corvette-c8-threejs-exp |
| Mustang | [Mustang_GT 2018](https://sketchfab.com/3d-models/mustang-gt-2018-dd4365565b6b4e0ea6c06a1ca4113e3e) | [Demonic Arts](https://sketchfab.com/Jesterz86) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) | github.com/maxfcraft/maxs-mustang |

Módosítások: méretre skálázás, középre igazítás, kerekek forgatható csoportokba szervezése, lámpaanyagok vezérlése (fék, index). A GT-R modell nem kereskedelmi licencű (NC-SA), ezért ez a bemutató csak nem kereskedelmi célra használható. Az alkalmazásban a jobb alsó „© MODELS” gomb mutatja a stáblistát.

Új autó felvétele: tedd a modellt a `public/models/` mappába, és vegyél fel egy új bejegyzést a `src/data/cars.ts`-ben (méret, motor, áttételek, licenc).

## A GT-R modell és a vizsgálati nézetek

A GT-R a valódi modellt használja, a procedurális belső részekkel együtt:

1. A modell helye: `public/models/gtr.glb` (glTF binary; Draco és meshopt tömörítés is működik).
2. Az irányát a `src/data/cars.ts` `rotateY` mezője adja (a mostani fájlnál 180°). Felülírható a `public/models/gtr.json` fájllal, például
   `{ "rotateY": 90, "flip": false, "scale": 1, "y": 0 }`.

A modellt automatikusan igazítja (hossz 4,71 m, a tengelytáv közepére centrálva). A saját kereke rejtve marad, mert a procedurális kerekek forognak. A motorháztető (`hood`/`bonnet` nevű node) nyílik, X-ray módban átlátszó lesz. A motor, a belső tér, az alváz és az üzemanyagtank továbbra is a procedurális változat.
