// TVmaze (CC BY-SA), IMDb via Cinemeta
const episodeTitlesRu=[], importanceCatalog={};
const externalRatingData={"series":{"imdb":{"id":"tt0325547","score":7.7}},"episodeSource":"TVmaze","episodes":{"1:1":{"score":8.3,"url":"https://www.tvmaze.com/episodes/398479/hellsing-1x01-the-undead"},"1:2":{"score":8.7,"url":"https://www.tvmaze.com/episodes/398480/hellsing-1x02-club-m"},"1:3":{"score":9,"url":"https://www.tvmaze.com/episodes/398481/hellsing-1x03-sword-dancer"},"1:4":{"score":8.7,"url":"https://www.tvmaze.com/episodes/398482/hellsing-1x04-innocent-as-a-human"},"1:5":{"score":9,"url":"https://www.tvmaze.com/episodes/398483/hellsing-1x05-brotherhood"},"1:6":{"score":9,"url":"https://www.tvmaze.com/episodes/398484/hellsing-1x06-dead-zone"},"1:7":{"score":9,"url":"https://www.tvmaze.com/episodes/398485/hellsing-1x07-duel"},"1:8":{"score":8.7,"url":"https://www.tvmaze.com/episodes/398486/hellsing-1x08-kill-house"},"1:9":{"score":8.7,"url":"https://www.tvmaze.com/episodes/398487/hellsing-1x09-red-rose-vertigo"},"1:10":{"score":9.3,"url":"https://www.tvmaze.com/episodes/398488/hellsing-1x10-master-of-monster"},"1:11":{"score":8,"url":"https://www.tvmaze.com/episodes/398489/hellsing-1x11-transcend-force"},"1:12":{"score":9,"url":"https://www.tvmaze.com/episodes/398490/hellsing-1x12-total-destruction"},"1:13":{"score":8.5,"url":"https://www.tvmaze.com/episodes/398491/hellsing-1x13-hellfire"}}};
const episodeCatalog=[
{"season":1,"episode":1,"title":"The Undead","airdate":"2001-10-10","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619255.jpg","description":"Полицейская Серас Виктория попадает в ловушку в захваченной деревне. Чтобы остановить вампира, Алукард предлагает ей сделать необратимый выбор."},
{"season":1,"episode":2,"title":"Club M","airdate":"2001-10-17","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619256.jpg","description":"Серас впервые выходит на охоту вместе с Алукардом. Преследуя пару молодых вампиров, она начинает понимать цену своей новой жизни."},
{"season":1,"episode":3,"title":"Sword Dancer","airdate":"2001-10-24","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619257.jpg","description":"В деле о нападениях вампиров появляется ещё один охотник. Методы священника Андерсона ставят Серас под удар."},
{"season":1,"episode":4,"title":"Innocent as a Human","airdate":"2001-10-31","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619258.jpg"},
{"season":1,"episode":5,"title":"Brotherhood","airdate":"2001-11-07","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619259.jpg"},
{"season":1,"episode":6,"title":"Dead Zone","airdate":"2001-11-14","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619260.jpg"},
{"season":1,"episode":7,"title":"Duel","airdate":"2001-11-21","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619261.jpg"},
{"season":1,"episode":8,"title":"Kill House","airdate":"2001-11-28","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619262.jpg"},
{"season":1,"episode":9,"title":"Red Rose Vertigo","airdate":"2001-12-05","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619263.jpg"},
{"season":1,"episode":10,"title":"Master of Monster","airdate":"2001-12-12","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619264.jpg"},
{"season":1,"episode":11,"title":"Transcend Force","airdate":"2001-12-19","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619265.jpg"},
{"season":1,"episode":12,"title":"Total Destruction","airdate":"2002-01-09","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619266.jpg"},
{"season":1,"episode":13,"title":"Hellfire","airdate":"2002-01-16","image":"https://static.tvmaze.com/uploads/images/medium_landscape/647/1619267.jpg"}
];
// Editorial markers by season:episode — category, spoiler-free note code and TVmaze episode ID.
const storyMarkers = {
  '1:1':['key','A',398479],
  '1:3':['important','m',398481],
  '1:5':['key','B',398483],
  '1:6':['key','B',398484],
  '1:9':['important','m',398487],
  '1:10':['important','d',398488],
  '1:11':['key','M',398489],
  '1:12':['important','b',398490],
  '1:13':['key','F',398491]
};
