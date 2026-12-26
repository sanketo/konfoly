// TVmaze (CC BY-SA), IMDb via Cinemeta
const episodeTitlesRu=[], importanceCatalog={};
const externalRatingData={"series":{"imdb":{"id":"tt4301160","score":8.1}},"episodeSource":"TVmaze","episodes":{"1:1":{"score":7.7,"url":"https://www.tvmaze.com/episodes/2306331/black-bird-1x01-pilot"},"1:2":{"score":7.9,"url":"https://www.tvmaze.com/episodes/2306332/black-bird-1x02-we-are-coming-father-abraham"},"1:3":{"score":8.3,"url":"https://www.tvmaze.com/episodes/2306333/black-bird-1x03-hand-to-mouth"},"1:4":{"score":8.1,"url":"https://www.tvmaze.com/episodes/2306334/black-bird-1x04-whatshername"},"1:5":{"score":8.3,"url":"https://www.tvmaze.com/episodes/2306335/black-bird-1x05-the-place-i-lie"},"1:6":{"score":8.4,"url":"https://www.tvmaze.com/episodes/2306336/black-bird-1x06-you-promised"}}};
const episodeCatalog=[
{"season":1,"episode":1,"title":"Pilot","airdate":"2022-07-08","image":"https://static.tvmaze.com/uploads/images/medium_landscape/415/1037893.jpg"},
{"season":1,"episode":2,"title":"We Are Coming, Father Abraham","airdate":"2022-07-08","image":"https://static.tvmaze.com/uploads/images/medium_landscape/415/1037897.jpg"},
{"season":1,"episode":3,"title":"Hand to Mouth","airdate":"2022-07-15","image":"https://static.tvmaze.com/uploads/images/medium_landscape/415/1037898.jpg"},
{"season":1,"episode":4,"title":"WhatsHerName","airdate":"2022-07-22","image":"https://static.tvmaze.com/uploads/images/medium_landscape/416/1041659.jpg"},
{"season":1,"episode":5,"title":"The Place I Lie","airdate":"2022-07-29","image":"https://static.tvmaze.com/uploads/images/medium_landscape/416/1041660.jpg"},
{"season":1,"episode":6,"title":"You Promised","airdate":"2022-08-05","image":"https://static.tvmaze.com/uploads/images/medium_landscape/417/1043777.jpg"}
];
// Editorial markers by season:episode — category, spoiler-free note code and TVmaze episode ID.
const storyMarkers = {
  '1:1':['key','A',2306331],
  '1:2':['important','p',2306332],
  '1:4':['important','c',2306334],
  '1:5':['key','D',2306335],
  '1:6':['key','F',2306336]
};
