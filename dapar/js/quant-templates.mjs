// Wording templates for the quantitative generator. Data only: no logic beyond
// listing the slots each template uses.
//
// Each template belongs to one variant of its family; the family decides what
// {a}, {b}, {c} and {d} hold for that variant (see gen-quant.mjs). {name},
// {object} and {place} come from the shared word lists below; {unit} comes from
// the family (km or miles for speed, meters or feet for geometry, hours or
// minutes for work). {object} is a singular noun that takes "a"; {place} is
// used after "the". A count slot that can be 1 names its noun after a colon,
// {a:sock} or {a:candy:candies}, and the generator writes "1 sock" or "3 socks".

const t = (variant, text) => ({
  variant,
  text,
  slots: [...new Set([...text.matchAll(/\{(\w+)(?::[^}]*)?\}/g)].map(m => m[1]))],
});

export const NAMES = [
  'Maya', 'Noa', 'Ethan', 'Liam', 'Yael', 'Omer', 'Ava', 'Daniel', 'Tamar', 'Jordan',
  'Itai', 'Sofia', 'Ariel', 'Chloe', 'Eitan', 'Lucas', 'Shira', 'Mia', 'Noah', 'Talia',
];

export const OBJECTS = [
  'backpack', 'jacket', 'lamp', 'skateboard', 'guitar', 'bike helmet', 'speaker', 'desk chair',
  'tablet', 'camera', 'sweater', 'board game', 'tennis racket', 'suitcase', 'pair of sneakers',
];

export const PLACES = [
  'museum', 'zoo', 'beach', 'lake', 'stadium', 'aquarium', 'library', 'science center',
  'water park', 'farmers market',
];

export const TEMPLATES = {
  // of: a = whole, b = percent. remaining: a = whole, b = percent used up. whole: a = part, b = percent.
  percent_of: [
    t('of', 'What is {b}% of {a}?'),
    t('of', '{name} has {a} stickers and gives {b}% of them to a younger cousin. How many stickers does {name} give away?'),
    t('of', 'The {place} had {a} visitors on Sunday, and {b}% of them were children. How many children visited the {place} on Sunday?'),
    t('of', 'A school has {a} students, and {b}% of them walk to school. How many students walk to school?'),
    t('of', '{name} wants to buy a {object} that costs ${a} and pays {b}% of the price as a deposit. How many dollars is the deposit?'),
    t('remaining', 'A store had {a} copies of a new video game and sold {b}% of them on the first day. How many copies were still in the store at the end of the day?'),
    t('remaining', '{name} saved ${a} and spent {b}% of it on a {object}. How many dollars does {name} have now?'),
    t('whole', '{name} has read {a} pages of a book, which is {b}% of the whole book. How many pages does the book have?'),
    t('whole', 'At a school, {a} students ride a bike to school. That is {b}% of all the students. How many students go to the school?'),
    t('whole', 'In a survey, {a} people said the {place} was their favorite place in town. That is {b}% of everyone surveyed. How many people were surveyed?'),
  ],

  // increase / decrease: a = start, b = percent. up_down / down_up: a = price, b = first percent, c = second percent.
  // find_up / find_down: a = old value, b = new value. original: a = sale price, b = percent off.
  percent_change: [
    t('increase', 'A {object} costs ${a}. The price goes up by {b}%. What is the new price, in dollars?'),
    t('increase', 'Last year {name} earned ${a} a month at a part-time job. This year the pay went up by {b}%. How many dollars a month does {name} earn now?'),
    t('decrease', 'A {object} that usually costs ${a} is on sale for {b}% off. What is the sale price, in dollars?'),
    t('decrease', 'The {place} had {a} visitors in May. In June, the number of visitors fell by {b}%. How many visitors came in June?'),
    t('up_down', 'A {object} costs ${a}. The store raises the price by {b}%, and a month later it lowers the new price by {c}%. What is the final price, in dollars?'),
    t('down_up', 'A {object} costs ${a}. It goes on sale for {b}% off. When the sale ends, the sale price is raised by {c}%. What is the price now, in dollars?'),
    t('find_up', 'The price of a {object} went up from ${a} to ${b}. By what percent did the price go up?'),
    t('find_down', 'The {place} had {a} visitors last month and {b} visitors this month. By what percent did the number of visitors go down?'),
    t('original', 'After a {b}% discount, a {object} costs ${a}. What was the price before the discount, in dollars?'),
    t('original', '{name} paid ${a} for a {object} that was {b}% off. What was the full price, in dollars?'),
  ],

  // mean: a = list of values, b = how many (as a word). missing: a = tests so far, b = average so far, c = target average.
  // combined: a = size of group 1, b = its average, c = size of group 2, d = its average.
  // removed: a = how many, b = average of all, c = average after one is removed.
  average: [
    t('mean', '{name} scored {a} on {b} math tests. What is the average score?'),
    t('mean', 'Over {b} days, {name} read {a} pages. What is the average number of pages read per day?'),
    t('mean', 'On {b} Saturdays, the {place} sold {a} tickets. What is the average number of tickets sold per Saturday?'),
    t('missing', '{name} has taken {a} tests and has an average score of {b}. What score does {name} need on the next test to bring the average up to {c}?'),
    t('missing', 'A basketball team scored an average of {b} points in its first {a} games. How many points must it score in the next game to make its average {c}?'),
    t('combined', 'In one class, {a} students took a quiz and their average was {b}. In another class, {c} students took the same quiz and their average was {d}. What is the average for all the students together?'),
    t('combined', '{name} worked {a} days and earned an average of ${b} a day, then worked {c} more days and earned an average of ${d} a day. What was the average earned per day over all the days?'),
    t('removed', 'The average of {a} numbers is {b}. When one of the numbers is removed, the average of the rest is {c}. What number was removed?'),
    t('removed', 'The average weight of {a} boxes on a truck is {b} kg. One box is unloaded, and the average weight of the boxes still on the truck is {c} kg. How many kilograms does the unloaded box weigh?'),
  ],

  // split: a, b = ratio, c = total (asks for the a share). from_part: a, b = ratio, c = size of the a part (asks for the total).
  // difference: a, b = ratio (b > a), c = how many more b than a (asks for the total).
  // three_way: a, b, c = ratio, d = total (asks for the c share). change: a, b = ratio, d = added to b, then a, c = new ratio.
  // ages: a = ratio now, b = years, c = ratio later (asks for the first age).
  ratio: [
    t('split', '{name} and a friend share ${c} in the ratio {a}:{b}. How many dollars does {name} get?'),
    t('split', 'The {place} had {c} visitors in one day. The ratio of adults to children was {a}:{b}. How many adults visited?'),
    t('split', 'A bag holds {c} beads, all red or blue. The ratio of red beads to blue beads is {a}:{b}. How many red beads are there?'),
    t('from_part', 'In a chess club, the ratio of boys to girls is {a}:{b}. There are {c} boys. How many members does the club have in all?'),
    t('from_part', 'A recipe uses flour and sugar in the ratio {a}:{b}. {name} uses {c} grams of flour. How many grams of flour and sugar does {name} use altogether?'),
    t('difference', 'In a parking lot at the {place}, the ratio of buses to cars is {a}:{b}. There are {c} more cars than buses. How many vehicles are there in all?'),
    t('difference', 'At a school, the ratio of students who walk to students who take the bus is {a}:{b}. There are {c} more bus riders than walkers. How many students walk or take the bus?'),
    t('three_way', 'A mix of nuts has peanuts, almonds and cashews in the ratio {a}:{b}:{c} by weight. The mix weighs {d} grams. How many grams of cashews are in it?'),
    t('three_way', '{name} mixes red, yellow and white paint in the ratio {a}:{b}:{c} to make {d} liters of paint. How many liters of white paint are used?'),
    t('change', 'A bag has red and blue marbles in the ratio {a}:{b}. After {d} blue marbles are added, the ratio becomes {a}:{c}. How many red marbles are in the bag?'),
    t('change', 'At a party, the ratio of boys to girls is {a}:{b}. Then {d} more girls arrive, and the ratio becomes {a}:{c}. How many boys are at the party?'),
    t('ages', "The ratio of {name}'s age to a cousin's age is {a}. In {b} years, the ratio will be {c}. How old is {name} now?"),
    t('ages', 'Right now, the ages of {name} and an older brother are in the ratio {a}. In {b} years, their ages will be in the ratio {c}. How old is {name} now?'),
  ],

  // distance: a = speed, b = hours. time: a = distance, b = speed. arrival: a = start time, b = distance, c = speed.
  // opposite: a, b = speeds, c = distance. catch_up: a = first speed, b = head start in hours, c = second speed.
  // catch_up_clock: a = first start, b = second start, c = first speed, d = second speed.
  // avg_speed: a = one-way distance, b = speed out, c = speed back.
  speed: [
    t('distance', '{name} drives at a steady {a} {unit} per hour for {b} hours. How many {unit} does {name} drive?'),
    t('distance', 'A train travels at {a} {unit} per hour. How far does it go in {b} hours, in {unit}?'),
    t('time', "The {place} is {a} {unit} from {name}'s home. {name} drives there at a steady {b} {unit} per hour. How many hours does the trip take?"),
    t('time', 'A bus covers {a} {unit} at a steady {b} {unit} per hour. How many hours does the ride take?'),
    t('arrival', '{name} sets out for the {place} at {a}. The trip is {b} {unit}, and {name} drives at a steady {c} {unit} per hour. At what time does {name} arrive?'),
    t('arrival', 'A train departs at {a} and travels {b} {unit} at {c} {unit} per hour without stopping. At what time does it arrive?'),
    t('opposite', 'Two cars start from the same spot at the same time and drive in opposite directions, one at {a} {unit} per hour and the other at {b} {unit} per hour. After how many hours are they {c} {unit} apart?'),
    t('opposite', 'Two towns are {c} {unit} apart. A bus departs from one town toward the other at {a} {unit} per hour. At the same time, a truck departs from the other town toward the first at {b} {unit} per hour. After how many hours do they meet?'),
    t('catch_up', 'A truck departs from a warehouse at {a} {unit} per hour. {b} hours later, a car departs from the same warehouse along the same road at {c} {unit} per hour. How many hours after it departs does the car catch up with the truck?'),
    t('catch_up', '{name} sets out on a road trip, driving at {a} {unit} per hour. {b} hours later, a friend sets out from the same house along the same route at {c} {unit} per hour. How many hours does the friend drive before catching up?'),
    t('catch_up_clock', 'A freight train departs from a station at {a}, traveling at {c} {unit} per hour. A passenger train departs from the same station at {b} on a parallel track in the same direction, traveling at {d} {unit} per hour. At what time does the passenger train catch up with the freight train?'),
    t('catch_up_clock', '{name} sets out from home at {a}, driving at {c} {unit} per hour. A friend sets out from the same home at {b} along the same road, driving at {d} {unit} per hour. At what time does the friend catch up?'),
    t('avg_speed', '{name} drives {a} {unit} to the {place} at {b} {unit} per hour and drives back the same way at {c} {unit} per hour. What is the average speed for the whole round trip, in {unit} per hour?'),
    t('avg_speed', 'A delivery van goes {a} {unit} at {b} {unit} per hour and returns along the same road at {c} {unit} per hour. What is its average speed for the round trip, in {unit} per hour?'),
  ],

  // together: a, b = time each alone. rate_time: a, b = rates per minute, c = total.
  // late_start: a = start time, b = both rates ("26 and 16"), c = minutes before the second starts, d = total.
  // remaining: a, b = hours each alone, c = hours the first works alone.
  work: [
    t('together', '{name} can paint a fence alone in {a} {unit}. A friend can paint the same fence alone in {b} {unit}. Working together, how many {unit} will it take them?'),
    t('together', 'One pipe fills a tank in {a} {unit}, and a second pipe fills it in {b} {unit}. How many {unit} does it take to fill the tank with both pipes open?'),
    t('together', 'A large printer finishes a print job in {a} {unit}, and a small printer finishes the same job in {b} {unit}. If both printers share the job, how many {unit} will it take?'),
    t('rate_time', 'Two printers work at the same time. One prints {a} pages per minute and the other prints {b} pages per minute. How many minutes will they take to print {c} pages?'),
    t('rate_time', 'Two machines at a bakery shape rolls. One shapes {a} rolls per minute and the other shapes {b} rolls per minute. Working together, how many minutes will they take to shape {c} rolls?'),
    t('late_start', 'Machines A and B fill {b} bottles per minute, respectively. Machine A starts at {a}, and machine B starts {c} minutes later. At what time will the two machines together have filled {d} bottles?'),
    t('late_start', 'Two pumps move {b} liters of water per minute, respectively. The first pump starts at {a}, and the second pump starts {c} minutes later. At what time will the pumps together have moved {d} liters?'),
    t('remaining', '{name} can paint a room alone in {a} hours, and a friend can paint it alone in {b} hours. {name} works alone for {c} hours, and then the friend joins. How many more hours does it take to finish the room?'),
    t('remaining', 'Pump A can empty a pool alone in {a} hours, and pump B can empty it alone in {b} hours. Pump A runs alone for {c} hours, and then pump B is turned on too. How many more hours until the pool is empty?'),
  ],

  // parity, sign, prime: no numbers. mod0: a = divisor. mod: a = divisor, b = remainder.
  number_props: [
    t('parity', '{name} picks an odd whole number n and an even whole number m. Which of these must be true?'),
    t('parity', 'Let n be an odd number and m be an even number. Which statement is always true?'),
    t('parity', 'In a card game, {name} draws an odd number n and an even number m. Which of the following must be true?'),
    t('mod0', 'Let n be a whole number that is a multiple of {a}. Which of these must be true?'),
    t('mod0', '{name} has n stickers and can split them into groups of {a} with none left over. Which statement about n must be true?'),
    t('mod', 'When the whole number n is divided by {a}, the remainder is {b}. Which of these must be true?'),
    t('mod', '{name} puts n marbles into bags of {a}. Every bag is full except one, which holds {b:marble}. Which statement about n must be true?'),
    t('sign', 'Let a be a negative number and b be a positive number. Which of these must be true?'),
    t('sign', '{name} writes a negative number a and a positive number b on the board. Which statement must be true?'),
    t('prime', 'Let p be a prime number greater than 2. Which of these must be true?'),
    t('prime', '{name} picks a prime number p that is larger than 2. Which statement about p is always true?'),
  ],

  // single / not: a = the color asked about, b and c = the other colors.
  // numbers: a = highest number, b = the divisor. replace / no_replace: a = wanted, b = the rest. dice: a = target sum.
  probability: [
    t('single', 'A bag of marbles has {a} red, {b} blue and {c} green. {name} takes one marble without looking. What is the probability that it is red?'),
    t('single', 'A drawer holds {b:white sock}, {a:black sock} and {c:gray sock}. {name} pulls out one sock at random. What is the probability that it is black?'),
    t('not', 'A jar has {a:lemon candy:lemon candies}, {b:cherry candy:cherry candies} and {c:mint candy:mint candies}. {name} picks one at random. What is the probability that it is not lemon?'),
    t('not', 'A box holds {b:blue pen}, {a:black pen} and {c:red pen}. If one pen is taken at random, what is the probability that it is not black?'),
    t('numbers', 'Cards numbered 1 to {a} are shuffled, and {name} draws one. What is the probability that the number on it is a multiple of {b}?'),
    t('numbers', 'A spinner has {a} equal sections numbered 1 to {a}. What is the probability of landing on a multiple of {b}?'),
    t('replace', 'A bag of marbles has {a} red and {b} blue. {name} takes a marble at random, puts it back, and then takes a marble again. What is the probability that both marbles are red?'),
    t('replace', 'A box holds {a:winning ticket} and {b:losing ticket}. {name} draws a ticket, puts it back, mixes the box, and draws again. What is the probability that both draws are winning tickets?'),
    t('no_replace', 'A bag of marbles has {a} red and {b} blue. {name} takes two marbles, one after the other, without putting the first one back. What is the probability that both are red?'),
    t('no_replace', 'A group has {a:girl} and {b:boy}. Two of them are picked at random, one after the other, to lead a project. What is the probability that both are girls?'),
    t('dice', '{name} rolls two fair six-sided dice. What is the probability that the two numbers add up to {a}?'),
    t('dice', 'Two fair dice, each numbered 1 to 6, are rolled together. What is the probability that the total is {a}?'),
  ],

  // rect_area: a = perimeter, b = length. square_area: a = perimeter. triangle_angle: a, b = two angles.
  // iso_base: a = angle between the equal sides. iso_apex: a = each equal angle. hyp: a, b = legs.
  // leg: a = long side, b = one leg. rect_perimeter: a = area, b = one side. scale: a = area, b, c = factors.
  geometry: [
    t('rect_area', 'A rectangle has a perimeter of {a} {unit}. Its length is {b} {unit}. What is its area, in square {unit}?'),
    t('rect_area', '{name} puts a fence {a} {unit} long all the way around a rectangular garden. One side of the garden is {b} {unit} long. What is the area of the garden, in square {unit}?'),
    t('square_area', 'A square has a perimeter of {a} {unit}. What is its area, in square {unit}?'),
    t('square_area', 'The border around a square patio is {a} {unit} long in all. What is the area of the patio, in square {unit}?'),
    t('triangle_angle', 'Two angles of a triangle measure {a} degrees and {b} degrees. How many degrees is the third angle?'),
    t('triangle_angle', '{name} draws a triangle. One angle is {a} degrees and another is {b} degrees. What is the size of the third angle, in degrees?'),
    t('iso_base', 'In an isosceles triangle, the angle between the two equal sides is {a} degrees. How many degrees is each of the other two angles?'),
    t('iso_apex', 'An isosceles triangle has two equal angles of {a} degrees each. How many degrees is the third angle?'),
    t('hyp', 'A right triangle has legs of {a} {unit} and {b} {unit}. How long is the longest side, in {unit}?'),
    t('hyp', '{name} walks {a} {unit} east and then {b} {unit} north. How far is {name} from the starting point in a straight line, in {unit}?'),
    t('leg', 'A ladder {a} {unit} long leans against a wall. Its foot is {b} {unit} from the wall. How high up the wall does the ladder reach, in {unit}?'),
    t('rect_perimeter', 'A rectangle has an area of {a} square {unit}. One side is {b} {unit} long. What is its perimeter, in {unit}?'),
    t('scale', 'A rectangle has an area of {a} square {unit}. Its length is multiplied by {b} and its width is multiplied by {c}. What is the area of the new rectangle, in square {unit}?'),
  ],
};
