// Question bank for the party quiz (/party/). Kept in the Worker so answers never reach a phone before the reveal.
// Each line: question|answer. Answers are said out loud, so every question has to work without options.
const BANK: Record<string, string> = {
  'Science and nature': `
What is the chemical symbol for gold?|Au
How many hearts does an octopus have?|Three
Which planet is the hottest in our solar system?|Venus
What is the largest organ of the human body?|The skin
What gas do plants take in to make food?|Carbon dioxide
How many bones does a typical adult human have?|206
What is the fastest land animal?|Cheetah
What is a group of crows called?|A murder
Which blood cells fight infection?|White blood cells
What is the hardest natural substance?|Diamond
What does a caterpillar turn into?|A butterfly or moth
Roughly how long does light from the Sun take to reach Earth?|8 minutes
Which is the only mammal that can truly fly?|Bat
Which part of a cell holds most of its DNA?|Nucleus
What is the largest animal ever known to have lived?|Blue whale
What colour is a polar bear's skin under its fur?|Black
Which metal is liquid at room temperature?|Mercury
How many legs does a lobster have, counting its claws?|10
What force keeps the planets in orbit around the Sun?|Gravity
What shape is wombat poo?|Cubes`,
  Geography: `
What is the capital of Australia?|Canberra
Which country has the most time zones, counting its territories?|France
What is the smallest country in the world?|Vatican City
Which ocean is the largest?|Pacific
What is the capital of Canada?|Ottawa
Which country is Mount Kilimanjaro in?|Tanzania
Which two rivers run through Iraq?|Tigris and Euphrates
What is the largest hot desert in the world?|Sahara
Which country is shaped like a boot?|Italy
Which city sits on two continents?|Istanbul
What is the capital of Japan?|Tokyo
Which country has the longest coastline?|Canada
What is the tallest mountain in the UK?|Ben Nevis
Machu Picchu is in which country?|Peru
What is the currency of Switzerland?|Swiss franc
Which country has a maple leaf on its flag?|Canada
What is the deepest lake in the world?|Lake Baikal
Which is the largest country in South America?|Brazil
What is the capital of Turkey?|Ankara
Which large island country lies off the south-east coast of Africa?|Madagascar`,
  History: `
In which year did the Titanic sink?|1912
Who was the first person to walk on the Moon?|Neil Armstrong
In which year did the Berlin Wall fall?|1989
How many wives did Henry VIII have?|Six
Which ancient civilisation built Machu Picchu?|Inca
The Great Fire of London was in which year?|1666
Who was the first woman to win a Nobel Prize?|Marie Curie
Cuneiform, one of the first writing systems, began where?|Mesopotamia
In which year did the Second World War end?|1945
What did the Romans call the city of London?|Londinium
Which volcano buried Pompeii?|Vesuvius
Who was the first emperor of Rome?|Augustus
The first modern Olympic Games were held in which city?|Athens
Which queen of Egypt was linked with Julius Caesar and Mark Antony?|Cleopatra
Who was the UK's first female prime minister?|Margaret Thatcher
Which country gave the Statue of Liberty to the United States?|France
Who was the first human in space?|Yuri Gagarin
Which wall did the Romans build across northern England?|Hadrian's Wall
How many years did the Hundred Years' War last?|116
Which British nurse was known as the Lady with the Lamp?|Florence Nightingale`,
  'Film, TV and music': `
What is the name of the toy cowboy in Toy Story?|Woody
Which film has the line "I'll be back"?|The Terminator
How many strings does a standard guitar have?|Six
Which band sang Bohemian Rhapsody?|Queen
In The Lion King, what is Simba's father called?|Mufasa
What kind of fish is Nemo?|Clownfish
Where does SpongeBob live?|In a pineapple
Who directed Jurassic Park?|Steven Spielberg
Which metal is Wolverine's skeleton coated in?|Adamantium
What is the name of Shrek's wife?|Fiona
Which singer released the album 21?|Adele
Which family lives at 742 Evergreen Terrace?|The Simpsons
In The Matrix, which pill does Neo take?|Red
Which fictional African country is Black Panther from?|Wakanda
How many keys does a standard piano have?|88
Which group released Dancing Queen?|ABBA
What is the name of the coffee shop in Friends?|Central Perk
Which wizard school does Harry Potter attend?|Hogwarts
Who played Jack in Titanic?|Leonardo DiCaprio
What instrument does Lisa Simpson play?|Saxophone`,
  'Sport and games': `
How many players does a football team have on the pitch?|11
In chess, which piece can only move diagonally?|Bishop
How often are the Summer Olympics normally held?|Every 4 years
Which country won the 2022 men's football World Cup?|Argentina
What is the highest score with one dart?|60
How many small squares are on a chessboard?|64
In tennis, what is a score of zero called?|Love
How long is a marathon, to the nearest kilometre?|42 km
Which sport uses a shuttlecock?|Badminton
What colour is the most valuable ball in snooker?|Black
How many holes are on a full golf course?|18
Which game's best-known enemy is a green creature called a Creeper?|Minecraft
What is Mario's brother called?|Luigi
How many dots are on a standard six-sided dice in total?|21
In Scrabble, how many points is the letter Q worth?|10
How many rings are on the Olympic flag?|Five
Which boxer was born Cassius Clay?|Muhammad Ali
How many players from one team are on a basketball court?|5
What is the national sport of Japan?|Sumo
Which Pokémon is number 25 in the Pokédex?|Pikachu`,
  'Food and odd facts': `
What is the main ingredient of hummus?|Chickpeas
Which nut is used to make marzipan?|Almond
Which country did pizza Margherita come from?|Italy
What fruit is dried to make a prune?|Plum
What fruit does guacamole come from?|Avocado
What is sushi rice seasoned with?|Vinegar
What is the most expensive spice by weight?|Saffron
Which sweet food made by insects almost never goes off?|Honey
What colour were most carrots grown before orange ones became popular?|Purple
What is tofu made from?|Soya beans
What is the fear of spiders called?|Arachnophobia
How many minutes are in a full day?|1,440
What is the national animal of Scotland?|Unicorn
What does the Q in QR code stand for?|Quick
Which letter does not appear in any US state name?|Q
What do you call a word that reads the same backwards?|Palindrome
How many zeros are in one million?|Six
Which month gets an extra day in a leap year?|February
Which bird is famous for copying human speech?|Parrot
What is the dot over a lowercase i called?|A tittle`,
};

export interface Question { cat: string; text: string; answer: string }
export const QUESTIONS: Question[] = Object.entries(BANK).flatMap(([cat, lines]) => lines.trim().split('\n').map((l) => {
  const [text, answer] = l.split('|').map((x) => x.trim());
  return { cat, text, answer };
}));
