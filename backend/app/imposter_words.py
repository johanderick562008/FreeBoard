"""Secret words for Imposter (Jan 2027), by category. Add or remove freely: one word or short name between commas.
Good words are things everyone in the group knows, with many possible clues."""

WORDS = {
    "Food": "Biryani, Dosa, Idli, Parotta, Pongal, Vada, Sambar, Curd rice, Lemon rice, Chapati, Noodles, Fried rice, Pizza, Burger, Samosa, Pani puri, "
            "Ice cream, Chocolate, Cake, Gulab jamun, Jalebi, Laddu, Payasam, Popcorn, Omelette, Sandwich, Pickle, Papad",
    "Drinks": "Filter coffee, Tea, Lassi, Buttermilk, Lemon juice, Sugarcane juice, Tender coconut, Milkshake, Rose milk, Soda",
    "Fruits and vegetables": "Mango, Banana, Jackfruit, Watermelon, Pineapple, Guava, Grapes, Orange, Coconut, Onion, Potato, Tomato, Carrot, Drumstick, Chilli",
    "On campus": "Library, Canteen, Hostel, Auditorium, Classroom, Laboratory, Exam hall, Parking, Gym, Playground, Notice board, Mess, Security gate, Staff room, Lift",
    "College life": "Attendance, Assignment, Internal exam, Semester, Bunking, Project, Presentation, Viva, Hall ticket, ID card, Timetable, Group study, Farewell, Freshers day, "
                    "Placement, Internship, Record note, Arrears, Seminar, Holiday",
    "Bag and desk": "Notebook, Pen, Calculator, Water bottle, Umbrella, Lunch box, Scissors, Ruler, Eraser, Stapler, Glue, Earphones, Charger, Keys, Wallet",
    "Around the house": "Pillow, Bucket, Mirror, Fan, Fridge, Pressure cooker, Mixer, Television, Broom, Blanket, Candle, Clock, Curtain, Sofa, Ladder, Washing machine, Doorbell, Comb",
    "Gadgets": "Laptop, Smartphone, Smart watch, Camera, Printer, Projector, Power bank, Keyboard, Mouse, Drone, Robot, Remote control, Speaker, Torch",
    "Animals": "Elephant, Tiger, Peacock, Monkey, Cow, Dog, Cat, Crocodile, Snake, Parrot, Penguin, Camel, Giraffe, Kangaroo, Dolphin, Bat, Owl, Butterfly, Mosquito, Ant, Lizard, Crab",
    "Sports and games": "Cricket, Football, Kabaddi, Badminton, Volleyball, Chess, Carrom, Kho kho, Swimming, Table tennis, Basketball, Cycling, Hide and seek, Ludo, Kite flying, Tug of war",
    "Places": "Beach, Temple, Airport, Railway station, Bus stand, Hospital, Cinema theatre, Zoo, Museum, Bank, Police station, Supermarket, Waterfall, Hill station, Petrol bunk, Park, Island, Desert, Farm",
    "Getting around": "Auto rickshaw, Bus, Train, Bicycle, Scooter, Aeroplane, Boat, Ambulance, Lorry, Tractor, Helicopter, Hot air balloon, Bullock cart",
    "Jobs": "Doctor, Teacher, Pilot, Chef, Farmer, Police, Tailor, Barber, Carpenter, Photographer, Lawyer, Plumber, Postman, Actor, Singer, Driver, Umpire, Journalist",
    "Festivals and events": "Diwali, Pongal festival, Onam, Christmas, Eid, Holi, Wedding, Birthday party, Concert, Magic show, Circus, Fireworks",
    "Nature": "Rain, Rainbow, Lightning, Moon, Volcano, River, Forest, Mountain, Snow, Sunset, Cloud, Earthquake, Waves, Shadow",
    "Things you do": "Sleeping, Singing, Dancing, Cooking, Shopping, Trekking, Gardening, Reading, Painting, Driving, Camping, Selfie, Yoga, Gossip, Running late",
}

ALL = [(word.strip(), category) for category, words in WORDS.items() for word in words.split(",")]
