# Smart Canteen food photography

## Review sheet

![Six dishes per row, in the order listed below](images/food-catalogue.webp)

The sheet shows the bundled catalogue, including the alternative kulfi for new installations. All images are original AI-generated food photography. They represent the recipes and do not document portions served by the kitchen.

## Inventory and dry run

The public menu and authenticated Admin food and category lists agreed on 48 dishes in eight active categories. There were no archived or additional dishes, no missing images and no broken deliveries. The old catalogue used 38 unique image sources. Ten repeated uses came from shared artwork. The 36 illustrations were 112–192 px square. Eleven older bundled photographs were 354 px square. Malai Kulfi already had a working 365 × 547 Admin upload with both Cloudinary identifiers. Keep that image and its metadata.

The read-only planner selected **47 replacements and one protected upload** using the Admin inventory. Direct local Atlas access failed during TLS negotiation. The local Cloudinary application key received HTTP 401 for a secret mismatch. No uploads or production edits were made. Recheck the inventory and access from the approved environment before applying.

| # | Category | Full-size WebP | Existing source | Proposed action |
| --- | --- | --- | --- | --- |
| 1 | Breakfast | [Batata Poha](../client/public/food/batata-poha.webp) | Embedded illustration | Replace |
| 2 | Breakfast | [Methi Thepla with Curd](../client/public/food/methi-thepla-with-curd.webp) | Embedded illustration | Replace |
| 3 | Breakfast | [Vegetable Upma](../client/public/food/vegetable-upma.webp) | Embedded illustration | Replace |
| 4 | Breakfast | [Moong Dal Chilla](../client/public/food/moong-dal-chilla.webp) | Embedded illustration | Replace |
| 5 | Breakfast | [Aloo Paratha with Curd](../client/public/food/aloo-paratha-with-curd.webp) | Embedded illustration | Replace |
| 6 | Breakfast | [Maska Bun](../client/public/food/maska-bun.webp) | Embedded illustration | Replace |
| 7 | Gujarati Snacks | [Punjabi Samosa](../client/public/food/punjabi-samosa.webp) | 354 px bundled photo | Replace |
| 8 | Gujarati Snacks | [Nylon Khaman](../client/public/food/nylon-khaman.webp) | Embedded illustration | Replace |
| 9 | Gujarati Snacks | [Kutchi Dabeli](../client/public/food/kutchi-dabeli.webp) | Embedded illustration | Replace |
| 10 | Gujarati Snacks | [Khandvi](../client/public/food/khandvi.webp) | Embedded illustration | Replace |
| 11 | Gujarati Snacks | [Surti Locho](../client/public/food/surti-locho.webp) | Embedded illustration | Replace |
| 12 | Gujarati Snacks | [Fafda with Papaya Sambharo](../client/public/food/fafda-with-papaya-sambharo.webp) | Embedded illustration | Replace |
| 13 | Fast Food | [Paneer Tikka Roll](../client/public/food/paneer-tikka-roll.webp) | 354 px bundled photo | Replace |
| 14 | Fast Food | [Crispy Veg Burger](../client/public/food/crispy-veg-burger.webp) | 354 px bundled photo | Replace |
| 15 | Fast Food | [Grilled Cheese Sandwich](../client/public/food/grilled-cheese-sandwich.webp) | 354 px bundled photo | Replace |
| 16 | Fast Food | [Margherita Pizza](../client/public/food/margherita-pizza.webp) | 354 px bundled photo | Replace |
| 17 | Fast Food | [Creamy Veg Penne](../client/public/food/creamy-veg-penne.webp) | 354 px bundled photo | Replace |
| 18 | Fast Food | [Vada Pav](../client/public/food/vada-pav.webp) | Embedded illustration | Replace |
| 19 | South Indian | [Masala Dosa](../client/public/food/masala-dosa.webp) | 354 px bundled photo | Replace |
| 20 | South Indian | [Idli Sambar](../client/public/food/idli-sambar.webp) | Embedded illustration | Replace |
| 21 | South Indian | [Medu Vada](../client/public/food/medu-vada.webp) | Embedded illustration | Replace |
| 22 | South Indian | [Onion Uttapam](../client/public/food/onion-uttapam.webp) | Embedded illustration | Replace |
| 23 | South Indian | [Lemon Rice](../client/public/food/lemon-rice.webp) | Embedded illustration | Replace |
| 24 | South Indian | [Curd Rice](../client/public/food/curd-rice.webp) | Embedded illustration | Replace |
| 25 | Chinese | [Veg Hakka Noodles](../client/public/food/veg-hakka-noodles.webp) | 354 px bundled photo | Replace |
| 26 | Chinese | [Veg Fried Rice](../client/public/food/veg-fried-rice.webp) | Embedded illustration | Replace |
| 27 | Chinese | [Schezwan Fried Rice](../client/public/food/schezwan-fried-rice.webp) | Embedded illustration | Replace |
| 28 | Chinese | [Veg Manchurian Dry](../client/public/food/veg-manchurian-dry.webp) | Embedded illustration | Replace |
| 29 | Chinese | [Chilli Paneer](../client/public/food/chilli-paneer.webp) | Embedded illustration | Replace |
| 30 | Chinese | [Sweet Corn Soup](../client/public/food/sweet-corn-soup.webp) | Embedded illustration | Replace |
| 31 | Main Course | [Gujarati Mini Thali](../client/public/food/gujarati-mini-thali.webp) | Embedded illustration | Replace |
| 32 | Main Course | [Dal Khichdi with Kadhi](../client/public/food/dal-khichdi-with-kadhi.webp) | Embedded illustration | Replace |
| 33 | Main Course | [Chole Rice](../client/public/food/chole-rice.webp) | Embedded illustration | Replace |
| 34 | Main Course | [Paneer Butter Masala with Rotli](../client/public/food/paneer-butter-masala-with-rotli.webp) | Embedded illustration | Replace |
| 35 | Main Course | [Vegetable Pulao with Raita](../client/public/food/vegetable-pulao-with-raita.webp) | Embedded illustration | Replace |
| 36 | Main Course | [Sev Tameta with Bajra Rotla](../client/public/food/sev-tameta-with-bajra-rotla.webp) | Embedded illustration | Replace |
| 37 | Beverages | [Classic Cold Coffee](../client/public/food/classic-cold-coffee.webp) | 354 px bundled photo | Replace |
| 38 | Beverages | [Masala Chaas](../client/public/food/masala-chaas.webp) | Embedded illustration | Replace |
| 39 | Beverages | [Adrak Chai](../client/public/food/adrak-chai.webp) | Embedded illustration | Replace |
| 40 | Beverages | [Mint Lime Cooler](../client/public/food/mint-lime-cooler.webp) | 354 px bundled photo | Replace |
| 41 | Beverages | [Kesar Lassi](../client/public/food/kesar-lassi.webp) | Embedded illustration | Replace |
| 42 | Beverages | [Kokum Sharbat](../client/public/food/kokum-sharbat.webp) | Embedded illustration | Replace |
| 43 | Desserts | [Brownie Sundae](../client/public/food/brownie-sundae.webp) | 354 px bundled photo | Replace |
| 44 | Desserts | [Gulab Jamun](../client/public/food/gulab-jamun.webp) | Embedded illustration | Replace |
| 45 | Desserts | [Kesar Shrikhand](../client/public/food/kesar-shrikhand.webp) | Embedded illustration | Replace |
| 46 | Desserts | [Mohanthal](../client/public/food/mohanthal.webp) | Embedded illustration | Replace |
| 47 | Desserts | [Rice Kheer](../client/public/food/rice-kheer.webp) | Embedded illustration | Replace |
| 48 | Desserts | [Malai Kulfi](../client/public/food/malai-kulfi.webp) | Admin Cloudinary upload | Keep existing upload |

### Other surfaces

- Explore categories and the Categories page use a dish from each corresponding category. The eight featured dishes each have their own photo. Existing popularity and rating rules stay unchanged.
- The original [homepage banner](../client/public/hero.webp) already uses a photographic composition and fits the layout. It stays in place.
- The isolated demo uses the same matching photos. Its existing [Chicken Biryani](../client/public/food/chicken-biryani.webp) is exclusive to that demo. The vegetarian seed catalogue remains unchanged.
- Existing numeric files remain available for historical image URLs. Historical orders keep their snapshots. The order list stays text-based and the receipt displays the saved image.
- Each new image is a 1200 × 900 WebP. The [480 × 360 previews](../client/public/food/small/) are for responsive bundled images. The public production upload path uses the original HTTPS delivery URL. Browsers lazy-load list photos and load detail photos eagerly. The dish name supplies the accessible image label.

## Rollout and rollback

Use the existing application credentials and the correct database. Do not use setup credentials or run the menu seeder to change existing records. The tool only accepts unchanged seed identities, categories and original reference values. It skips custom images, removed images, archived items, new IDs and records with ownership metadata.

1. From the project root run `npm run photos -- --dry-run`. Review every proposed dish and the resulting SHA-256 digest. The digest includes both the expected original references and the new photo bytes. A change requires a new review.
2. Check the local runtime key with `npm run cloudinary:check --workspace server`. Stop on a denial. The sync cannot change credentials or grant permissions.
3. Only after explicit approval, run `npm run photos -- --apply DIGEST`, replacing DIGEST with the reviewed value. The tool saves original references and individual upload receipts under the Git-ignored `server/.local/photo-sync/DIGEST/`. Keep this directory private and backed up. Run from one machine at a time. A retry from the same directory reuses saved receipts. A process crash between remote upload and receipt creation can leave an unreferenced image. Inspect manually before retrying. Never delete an asset based on its name alone.
4. The existing uploader uses a unique public ID with overwrite disabled inside smart-canteen. The tool checks HTTPS, folder, cloud, ID and exact WebP bytes before one transaction changes only image, imageKey and imageAssetId. If any original reference changed, the transaction aborts. Check the public menu and dashboard after applying.
5. If necessary, run `npm run photos -- --rollback DIGEST` from the same checkout with its saved receipts. It restores the original image fields only while the replacement is still present. A subsequent Admin edit blocks the transaction. Rollback leaves Cloudinary files intact, including any referenced by newer orders. Repeat the dry run to verify the restored inventory.

## Generation notes

Built-in ImageGen generated one photograph-style asset per dish. Sharp produced both WebP sizes. The common prompt was followed by each exact subject and direction below, in sheet order. The demo-only image used the final independent prompt.

> Photorealistic natural editorial food photography for an Indian Gujarati vegetarian college canteen menu. Create one polished restaurant photograph, landscape 4:3. One believable serving on a warm pale cream lightly mottled stone counter. Soft side window light from upper left, gentle shadows, subtle contrast, rich natural color, enticingly sharp crisp textures, realistic handmade imperfections and restrained food styling. Center the food in the middle 70% of the frame for responsive square and wide crops. Fill the frame generously with the dish, leaving a small amount of clean counter around it. Simple contemporary plain off-white ceramic or Indian stainless serveware appropriate to the dish. No ornamental props or scattered ingredients, no hands, people, lettering, logos, labels, packaging, watermarks, collages, borders, illustrations, plastic CGI look, meat, fish or egg.

<details>
<summary>Individual prompts</summary>

1. Batata Poha. Lemon-squeezed poha with potato, peanuts and a handful of fine sev. High oblique view, shallow bowl. Distinct soft flat golden-yellow poha flakes interspersed with diced potato, browned peanuts, black mustard seeds, curry leaves. Thin threadlike yellow sev on top and small lemon wedge. Flattened flakes, not long rice grains.
2. Methi Thepla with Curd. Three soft fenugreek theplas with a cup of plain curd and mango pickle. Three thin round golden-brown fenugreek-speckled theplas casually stacked on a steel plate, one folded, soft char marks, tiny katori of white curd, spoonful of red mango pickle. High angle.
3. Vegetable Upma. Warm roasted rava cooked with carrots, peas and a curry leaf tadka. Grainy moist semolina, off-white not yellow, green peas, tiny orange carrot cubes and dark mustard seeds. A loose scoop in a bowl, three-quarter overhead.
4. Moong Dal Chilla. Two green gram pancakes with grated carrot, ginger and coriander chutney. Two thin pan-toasted savoury yellow-green lentil pancakes folded in half, scattered carrot flecks, small bowl of green coriander chutney. Angled overhead.
5. Aloo Paratha with Curd. A griddle-toasted paratha filled with cumin potatoes, served with chilled curd. A round golden blistered paratha cut in halves showing a thin layer of mashed spiced potato. Delicate sheen of ghee. White yogurt in a side katori. Three-quarter overhead.
6. Maska Bun. An eggless bakery bun split, toasted and spread with salted butter. Low three-quarter close-up. One single round soft Indian bakery bun cut horizontally, its glossy tanned dome rests at an angle on the bottom half so its buttery toasted fluffy crumb is visible. Plain salted butter melting on cut face, no other filling.
7. Punjabi Samosa. Two crisp potato and green pea samosas with coriander chutney. Exactly two large triangular pyramid samosas, bubbled golden fried pastry, one cracked open to show potato and peas. Tiny steel cup of green chutney. Three-quarter angle.
8. Nylon Khaman. Four fluffy pieces of Surat-style khaman with mustard tempering and grated coconut. Exactly four square blocks of vibrant lemon yellow, visibly airy spongy steamed khaman, black mustard seed tempering, curry leaves, green chili and finely grated white coconut. Close three-quarter angle.
9. Kutchi Dabeli. Toasted pav stuffed with spiced potato, masala peanuts, pomegranate and sev. Single square rounded Gujarati pav, glossy toasted top, sides tightly packed with red-brown spiced mashed potato filling, fine yellow sev sticking to all exposed edges and a few red pomegranate arils and roasted peanuts. Low front view. No patty.
10. Khandvi. Delicate rolls of gram flour and curd finished with sesame, coconut and coriander. Seven tiny tight spirals of paper-thin tender yellow gram flour sheets, lying on their sides on a plate, spiral ends facing camera. Black mustard seeds, white sesame, grated coconut and green coriander. Three-quarter close view.
11. Surti Locho. Soft steamed chana dal topped with raw onion, lime, sev and locho masala. Authentic Surat street-style soft scooped yellow crushed irregular steamy dal cake, a soft lumpy moist mound on a small steel plate with a fine sev topping, masala powder, diced red onion and wedge of lime. No neat squares, no rice.
12. Fafda with Papaya Sambharo. Crunchy ajwain fafda with warm raw papaya sambharo and a fried green chilli. Several long thin wide pale golden fried ribbons of fafda with blistered surfaces and irregular edges stacked lengthwise across a steel plate. Shredded lightly yellow green papaya sambharo with mustard seeds, whole fried green chilli. High oblique angle.
13. Paneer Tikka Roll. Tandoori paneer, peppers and sliced onions wrapped in a paratha with mint chutney. One rolled char-marked Indian paratha cut into two halves with cut ends toward camera showing distinct cubed white paneer with red-orange tikka coating, green peppers, onion threads, mint chutney. Low three-quarter angle.
14. Crispy Veg Burger. A crunchy vegetable patty with cheese, lettuce and eggless sauce in a sesame bun. One stacked sesame bun vegetarian burger, one crunchy golden breaded vegetable cutlet, cheese, green lettuce, tomato slice and dab of eggless sauce, no sides. Near eye level.
15. Grilled Cheese Sandwich. A toasted corn, capsicum and cheese sandwich with green chutney. Grilled triangular sandwich halves leaning together, toasted grill stripes on the bread, melted cheese, yellow corn and green capsicum visible along cut edges, tiny green chutney dip. Low three-quarter angle.
16. Margherita Pizza. A personal pizza with tomato sauce, vegetarian mozzarella and basil. One round small Indian cafe pizza, thin golden blistered crust, red tomato sauce, melty white mozzarella and a few fresh basil leaves, near overhead. No extra toppings.
17. Creamy Veg Penne. Eggless penne in a creamy garlic sauce with peppers, broccoli and herbs. Visible tubes of penne coated in white creamy garlic sauce, small broccoli florets and red and green pepper strips, pepper and herb flecks. White pasta bowl, three-quarter overhead.
18. Vada Pav. A hot batata vada tucked into pav with dry garlic chutney and fried chilli. A single authentic Mumbai vada pav. Soft square unseeded pav with a whole round yellow chickpea battered fried potato ball inside, red dry garlic chutney, one blistered green chili. Low three-quarter view.
19. Masala Dosa. Crisp dosa folded over potato masala with sambar and coconut chutney. A golden thin crisp lacy rolled dosa lying diagonally on a steel plate, open end reveals turmeric yellow potato filling. Two small katoris with sambar and white coconut chutney tucked behind. Oblique view.
20. Idli Sambar. Three steamed idlis with vegetable sambar and fresh coconut chutney. Exactly three plump white domed steamed rice idlis on a steel plate, two small steel bowls of orange vegetable sambar and white coconut chutney close beside them. Angled overhead.
21. Medu Vada. Two golden urad dal vadas with black pepper, sambar and coconut chutney. Exactly two crisp golden savory doughnut-shaped urad dal fritters with small central holes, craggy surfaces flecked with spices, two small bowls of sambar and white coconut chutney. Close three-quarter view.
22. Onion Uttapam. A thick rice pancake studded with red onion, tomato and coriander, with coconut chutney. One thick round white rice pancake browned at edges, studded with plenty of chopped red onion, diced tomato and coriander. Small coconut chutney bowl. Nearly overhead.
23. Lemon Rice. Turmeric rice tossed with lemon juice, roasted peanuts, curry leaves and chana dal. Distinct long grains of lemon-yellow rice, roasted peanuts, mustard seeds, chana dal, curry leaves and a lemon wedge in a shallow bowl. High oblique angle.
24. Curd Rice. Soft rice mixed with fresh curd, ginger, pomegranate and a mustard seed tadka. Creamy soft white yogurt rice with visible small rice grains, a restrained topping of ruby pomegranate arils, mustard seeds and curry leaves. High oblique angle.
25. Veg Hakka Noodles. Eggless noodles wok-tossed with shredded cabbage, carrot and spring onion. Glossy pale wheat noodles stir fried with thin strips of cabbage, carrot and slivers of spring onions in a white bowl. Oblique angle.
26. Veg Fried Rice. Long-grain rice stir-fried with beans, carrots, spring onions and light soy. Separate off-white long rice grains lightly tossed with diced green beans, chopped carrots, spring onion and black pepper. High angle. No egg.
27. Schezwan Fried Rice. Vegetable fried rice with a fiery red chilli and garlic Schezwan sauce. Fiery orange-red sauce coats each distinct grain of wok-tossed long rice, finely diced red and green bell pepper and carrot, chopped spring onions and red chilli flakes. White bowl. High oblique view.
28. Veg Manchurian Dry. Six crisp cabbage and carrot dumplings glazed with chilli, garlic and soy. Six irregular round fried cabbage dumplings, dark reddish-brown sticky soy glaze, minced garlic and scallions, dry style with no pool of sauce. Three-quarter view.
29. Chilli Paneer. Paneer cubes, bell peppers and onion tossed in a tangy Indo-Chinese sauce. Stir fried large golden-edged white paneer cubes, red and green bell pepper and onion petals in a glossy reddish-brown chili sauce with a few green chili slices. Angled three-quarter view.
30. Sweet Corn Soup. A peppery cup of sweet corn soup with diced vegetables and spring onion. Translucent silky pale golden thick broth with bright yellow sweetcorn kernels, finely diced carrot, chopped scallions, flecks of ground pepper. Single soup cup, high angle.
31. Gujarati Mini Thali. Three rotlis, seasonal shaak, sweet-sour Gujarati dal, rice and a little pickle. Overhead of one round steel thali. Three folded thin rotlis, white rice mound, two small katoris of spiced potato green beans shaak and golden soupy Gujarati dal, tiny bit of mango pickle. Simple realistic modest meal.
32. Dal Khichdi with Kadhi. Soft moong dal khichdi with ghee and a side of ginger-spiced Gujarati kadhi. Two closely set katoris on plate. Main is soft homely golden-yellow thick lentil and rice khichdi, split moong grains and melting ghee, smaller side cup of creamy off-white thin kadhi with curry leaves and mustard tempering. High angle.
33. Chole Rice. Chickpeas simmered in onion-tomato masala over steamed rice with a lemon wedge. Shallow bowl of fluffy white basmati rice topped half with saucy whole brown chickpeas in rich reddish onion tomato gravy. Small lemon wedge. High oblique angle.
34. Paneer Butter Masala with Rotli. Paneer in a buttery tomato and cashew gravy with three whole wheat rotlis. Katori of silky orange-red tomato cashew gravy, cubes of white paneer, tiny cream swirl and kasuri methi. Three soft folded thin wheat rotlis on same plate beside it. High oblique.
35. Vegetable Pulao with Raita. Basmati rice cooked with peas, carrots and whole spices, served with cucumber raita. Mound of fragrant long white basmati rice with peas, carrots, green beans, cumin and whole spices. Small steel cup of cucumber raita. High angle.
36. Sev Tameta with Bajra Rotla. Kathiyawadi tomato shaak topped with crunchy sev, with two pearl millet rotlas. Rustic red cooked chunky tomato curry piled with crunchy fine golden sev in a katori alongside two thick hand-patted round grey-brown millet flatbreads with light griddle marks. Angled overhead.
37. Classic Cold Coffee. Chilled milk coffee blended with cocoa and finished with whipped cream. Single clear medium-height glass of frothy chilled mocha brown coffee with a small whipped cream swirl and cocoa dusting. Straight-on slight top angle, entire drink visible, no straw.
38. Masala Chaas. A chilled glass of Gujarati buttermilk with roasted cumin, coriander and rock salt. Single short clear tumbler of thin white buttermilk, roasted ground cumin and fresh coriander specks on foamy white surface, chilled condensation. Mildly elevated angle showing surface and glass.
39. Adrak Chai. A small cup of strong milk tea brewed with crushed ginger and cardamom. Single short fluted transparent Indian cutting chai glass with amber-caramel milky ginger tea and tiny edge bubbles, faint wisp of steam. Three-quarter view, no saucer.
40. Mint Lime Cooler. Fresh lime juice, crushed mint and soda over ice. Single medium clear tumbler with pale sparkling fresh lime soda, crushed fresh mint leaves, lime slices and translucent ice, condensation on glass, slightly above eye-level.
41. Kesar Lassi. Thick sweet lassi blended with saffron and topped with slivered pistachios. Single glass of thick pale saffron yellow frothy yogurt lassi topped with slivered green pistachios and fine deep red saffron threads. Slightly above eye-level.
42. Kokum Sharbat. A chilled sweet-tart kokum drink with a pinch of black salt and cumin. One clear short tumbler of rich translucent deep burgundy ruby red kokum juice, clear ice cubes and tiny flecks of cumin. Condensation on the glass, slightly elevated view. No other fruit.
43. Brownie Sundae. Warm eggless chocolate brownie with vanilla ice cream and chocolate sauce. One square of dark fudgy crackly eggless chocolate brownie topped with a round scoop of melting vanilla ice cream and a drizzle of dark chocolate sauce. Low three-quarter close-up.
44. Gulab Jamun. Two soft khoya dumplings served warm in cardamom syrup. Exactly two round deep chestnut brown gulab jamuns with delicate porous texture, glistening in a little translucent cardamom sugar syrup in a small bowl. Close three-quarter view.
45. Kesar Shrikhand. Chilled hung curd folded with saffron, cardamom and pistachios. A small ceramic bowl of very thick pale yellow saffron hung yogurt with lustrous spoon swirls, cardamom flecks, a few saffron threads and pistachio slivers. High oblique view.
46. Mohanthal. Two squares of slow-roasted Gujarati besan sweet with ghee and almond slivers. Exactly two thick warm caramel golden-brown squares of Gujarati mohanthal, coarse crumbly gram-flour fudge with distinct grainy texture, a few slivered almonds pressed on the top. Low three-quarter view.
47. Rice Kheer. Milk and rice pudding scented with cardamom and topped with raisins and almonds. Small bowl of ivory creamy rice kheer, discernible short soft grains of rice in milky pudding with golden raisins and almond slivers. High oblique view.
48. Malai Kulfi. A frozen reduced-milk kulfi on a stick with cardamom and pistachio. A single traditional off-white Indian kulfi shaped as a long gently tapered cylinder with flat narrow end, on a wooden stick, lying diagonally across a plate with embedded pistachio flecks, fine creamy frozen texture. Three-quarter overhead.

**Separate demo image**

Photorealistic natural editorial food photography for an Indian college canteen menu. Create one polished restaurant photograph, landscape 4:3. One believable serving on a warm pale cream lightly mottled stone counter. Soft side window light from upper left, gentle shadows, subtle contrast, rich natural color, enticingly sharp crisp textures, realistic handmade imperfections and restrained food styling. Center the food in the middle 70% of the frame for responsive square and wide crops. Fill the frame generously with the dish, leaving a small amount of clean counter around it. Simple contemporary plain off-white ceramic or Indian stainless serveware appropriate to the dish. No ornamental props or scattered ingredients, no hands, people, lettering, logos, labels, packaging, watermarks, collages, borders, illustrations, plastic CGI look, fish or egg. Chicken Biryani. Fragrant basmati rice layered with spiced chicken, mint and fried onions. A bowl of long fluffy aromatic white and saffron yellow rice with spiced browned bone-in chicken pieces, crisp fried onion slivers and mint leaves. Three-quarter overhead view.

</details>
