// Question bank for the party quiz (/party/). Kept in the Worker so answers never reach a phone before the reveal.
// Each line: question|right answer|wrong|wrong|wrong. Options are shuffled when asked.
const BANK: Record<string, string> = {
  'Science and nature': `
What is the chemical symbol for gold?|Au|Ag|Go|Gd
How many hearts does an octopus have?|Three|One|Two|Eight
Which planet is the hottest in our solar system?|Venus|Mercury|Mars|Jupiter
What is the largest organ of the human body?|The skin|The liver|The lungs|The brain
What gas do plants take in to make food?|Carbon dioxide|Oxygen|Nitrogen|Helium
How many bones does a typical adult human have?|206|186|226|306
What is the fastest land animal?|Cheetah|Lion|Pronghorn|Greyhound
What is a group of crows called?|A murder|A parliament|A gaggle|A pride
Which blood cells fight infection?|White blood cells|Red blood cells|Platelets|Skin cells
What is the hardest natural substance?|Diamond|Quartz|Granite|Titanium
What does a caterpillar turn into?|A butterfly or moth|A beetle|A dragonfly|A wasp
Roughly how long does light from the Sun take to reach Earth?|8 minutes|8 seconds|8 hours|8 days
Which is the only mammal that can truly fly?|Bat|Flying squirrel|Sugar glider|Colugo
What part of a cell contains most of its DNA?|Nucleus|Membrane|Ribosome|Vacuole
What is the largest animal ever known to have lived?|Blue whale|African elephant|Megalodon|Colossal squid
What colour is a polar bear's skin under its fur?|Black|White|Pink|Grey
Which metal is liquid at room temperature?|Mercury|Lead|Tin|Zinc
How many legs does a lobster have, counting its claws?|10|6|8|12
What force keeps the planets in orbit around the Sun?|Gravity|Magnetism|Friction|Static electricity
What shape is wombat poo?|Cubes|Spheres|Spirals|Pyramids`,
  Geography: `
What is the capital of Australia?|Canberra|Sydney|Melbourne|Perth
Which country has the most time zones, counting its territories?|France|Russia|United States|China
What is the smallest country in the world?|Vatican City|Monaco|San Marino|Malta
Which ocean is the largest?|Pacific|Atlantic|Indian|Arctic
What is the capital of Canada?|Ottawa|Toronto|Vancouver|Montreal
Mount Kilimanjaro is in which country?|Tanzania|Kenya|Uganda|Ethiopia
Which two rivers run through Iraq?|Tigris and Euphrates|Nile and Jordan|Indus and Ganges|Danube and Rhine
What is the largest hot desert in the world?|Sahara|Gobi|Kalahari|Arabian
Which country is shaped like a boot?|Italy|Greece|Portugal|Croatia
Which city sits on two continents?|Istanbul|Cairo|Moscow|Athens
What is the capital of Japan?|Tokyo|Kyoto|Osaka|Seoul
Which country has the longest coastline?|Canada|Australia|Indonesia|Norway
What is the tallest mountain in the UK?|Ben Nevis|Snowdon|Scafell Pike|Slieve Donard
Machu Picchu is in which country?|Peru|Mexico|Bolivia|Chile
What is the currency of Switzerland?|Swiss franc|Euro|Krone|Swiss mark
Which country has a maple leaf on its flag?|Canada|Lebanon|Austria|Denmark
What is the deepest lake in the world?|Lake Baikal|Lake Superior|Loch Ness|Lake Victoria
Which is the largest country in South America?|Brazil|Argentina|Colombia|Peru
What is the capital of Turkey?|Ankara|Istanbul|Izmir|Antalya
Which of these countries is in the southern hemisphere?|Madagascar|Egypt|Mexico|India`,
  History: `
In which year did the Titanic sink?|1912|1905|1918|1923
Who was the first person to walk on the Moon?|Neil Armstrong|Buzz Aldrin|Yuri Gagarin|Michael Collins
In which year did the Berlin Wall fall?|1989|1979|1991|1968
How many wives did Henry VIII have?|Six|Four|Five|Eight
Which ancient civilisation built Machu Picchu?|Inca|Aztec|Maya|Olmec
The Great Fire of London was in which year?|1666|1566|1766|1605
Who was the first woman to win a Nobel Prize?|Marie Curie|Rosalind Franklin|Ada Lovelace|Mother Teresa
Cuneiform, one of the first writing systems, began where?|Mesopotamia|Greece|China|Rome
In which year did the Second World War end?|1945|1939|1943|1950
What did the Romans call the city of London?|Londinium|Lutetia|Eboracum|Camelot
Which volcano buried Pompeii?|Vesuvius|Etna|Krakatoa|Stromboli
Who was the first emperor of Rome?|Augustus|Julius Caesar|Nero|Caligula
The first modern Olympic Games were held in which city?|Athens|Paris|London|Rome
Which queen of Egypt was linked with Julius Caesar and Mark Antony?|Cleopatra|Nefertiti|Hatshepsut|Boudicca
Who was the UK's first female prime minister?|Margaret Thatcher|Theresa May|Liz Truss|Barbara Castle
Which country gave the Statue of Liberty to the United States?|France|Britain|Spain|Italy
Who was the first human in space?|Yuri Gagarin|Alan Shepard|John Glenn|Valentina Tereshkova
Which wall did the Romans build across northern England?|Hadrian's Wall|Offa's Dyke|The Great Wall|Caesar's Wall
How long did the Hundred Years' War last?|116 years|100 years|99 years|85 years
The shortest war on record, in 1896, lasted about how long?|40 minutes|4 days|2 weeks|3 months`,
  'Film, TV and music': `
What is the name of the toy cowboy in Toy Story?|Woody|Buzz|Andy|Jessie
Which film has the line "I'll be back"?|The Terminator|RoboCop|Predator|Die Hard
How many strings does a standard guitar have?|Six|Four|Five|Eight
Which band sang Bohemian Rhapsody?|Queen|The Beatles|ABBA|Led Zeppelin
In The Lion King, what is Simba's father called?|Mufasa|Scar|Rafiki|Zazu
What kind of fish is Nemo?|Clownfish|Goldfish|Angelfish|Blue tang
Where does SpongeBob live?|In a pineapple|In a rock|In a shell|In a bucket
Who directed Jurassic Park?|Steven Spielberg|James Cameron|George Lucas|Ridley Scott
Which metal is Wolverine's skeleton coated in?|Adamantium|Vibranium|Titanium|Mithril
What is the name of Shrek's wife?|Fiona|Aurora|Belle|Ariel
Which singer released the album 21?|Adele|Taylor Swift|Rihanna|Beyoncé
Which family lives at 742 Evergreen Terrace?|The Simpsons|The Griffins|The Addams Family|The Flintstones
In The Matrix, which pill does Neo take?|Red|Blue|Green|White
Which fictional African country is Black Panther from?|Wakanda|Zamunda|Genovia|Latveria
How many keys does a standard piano have?|88|76|92|100
Which group released Dancing Queen?|ABBA|Boney M.|Bee Gees|Spice Girls
What is the name of the coffee shop in Friends?|Central Perk|Monk's Café|The Bronze|Café Nervosa
Which wizard school does Harry Potter attend?|Hogwarts|Durmstrang|Beauxbatons|Ilvermorny
Who played Jack in Titanic?|Leonardo DiCaprio|Brad Pitt|Matt Damon|Johnny Depp
What instrument does Lisa Simpson play?|Saxophone|Trumpet|Violin|Drums`,
  'Sport and games': `
How many players does a football team have on the pitch?|11|9|10|12
In chess, which piece can only move diagonally?|Bishop|Rook|Knight|Queen
How often are the Summer Olympics normally held?|Every 4 years|Every 2 years|Every 3 years|Every 5 years
Which country won the 2022 men's football World Cup?|Argentina|France|Brazil|Croatia
What is the highest score with one dart?|60|50|100|180
How many squares are on a chessboard?|64|81|100|49
In tennis, what is a score of zero called?|Love|Nil|Duck|Deuce
How long is a marathon, to the nearest kilometre?|42 km|40 km|45 km|38 km
Which sport uses a shuttlecock?|Badminton|Squash|Table tennis|Lacrosse
What colour is the most valuable ball in snooker?|Black|Pink|Blue|Red
How many holes are on a full golf course?|18|16|20|12
Which game's best-known enemy is a green creature called a Creeper?|Minecraft|Fortnite|Terraria|Roblox
What is Mario's brother called?|Luigi|Wario|Yoshi|Toad
How many dots are on a standard six-sided dice in total?|21|18|24|36
In Scrabble, how many points is the letter Q worth?|10|8|5|12
How many rings are on the Olympic flag?|Five|Four|Six|Seven
Which boxer was born Cassius Clay?|Muhammad Ali|Mike Tyson|Joe Frazier|George Foreman
How many players from one team are on a basketball court?|5|6|7|4
What is the national sport of Japan?|Sumo|Judo|Karate|Kendo
Which Pokémon is number 25 in the Pokédex?|Pikachu|Bulbasaur|Charizard|Eevee`,
  'Food and odd facts': `
What is the main ingredient of hummus?|Chickpeas|Lentils|Butter beans|Aubergine
Which nut is used to make marzipan?|Almond|Hazelnut|Cashew|Walnut
Which country did pizza Margherita come from?|Italy|Greece|United States|Spain
What fruit is dried to make a prune?|Plum|Grape|Fig|Apricot
Botanically, which of these is a berry?|Banana|Strawberry|Raspberry|Blackberry
What is sushi rice seasoned with?|Vinegar|Soy sauce|Lemon juice|Fish sauce
What is the most expensive spice by weight?|Saffron|Vanilla|Cardamom|Cinnamon
Which food practically never spoils?|Honey|Bread|Butter|Jam sponge
What colour were most carrots grown before orange ones became popular?|Purple|Blue|Green|Pink
What is tofu made from?|Soya beans|Rice|Milk|Wheat
What is the fear of spiders called?|Arachnophobia|Claustrophobia|Acrophobia|Ophidiophobia
How many minutes are in a full day?|1,440|1,240|2,400|3,600
What is the national animal of Scotland?|Unicorn|Red deer|Highland cow|Golden eagle
What does the Q in QR code stand for?|Quick|Quality|Query|Quantum
Which letter does not appear in any US state name?|Q|Z|X|J
What do you call a word that reads the same backwards?|Palindrome|Anagram|Synonym|Acronym
How many zeros are in one million?|Six|Five|Seven|Nine
Which month can have 29 days?|February|April|June|November
Which bird is famous for copying human speech?|Parrot|Penguin|Pigeon|Puffin
What is the dot over a lowercase i called?|A tittle|A jot|A speck|An umlaut`,
};

export interface Question { cat: string; text: string; right: string; wrong: string[] }
export const QUESTIONS: Question[] = Object.entries(BANK).flatMap(([cat, lines]) => lines.trim().split('\n').map((l) => {
  const [text, right, ...wrong] = l.split('|').map((s) => s.trim());
  return { cat, text, right, wrong };
}));
