// TVmaze (CC BY-SA), IMDb via Cinemeta
const episodeTitlesRu=[], importanceCatalog={};
const externalRatingData={"series":{"imdb":{"id":"tt32252772","score":8.1}},"episodeSource":"TVmaze","episodes":{"1:1":{"score":8.3,"url":"https://www.tvmaze.com/episodes/3003167/dexter-original-sin-1x01-and-in-the-beginning"},"1:2":{"score":8.3,"url":"https://www.tvmaze.com/episodes/3038050/dexter-original-sin-1x02-kid-in-a-candy-store"},"1:3":{"score":8.4,"url":"https://www.tvmaze.com/episodes/3038058/dexter-original-sin-1x03-miami-vice"},"1:4":{"score":8.3,"url":"https://www.tvmaze.com/episodes/3038059/dexter-original-sin-1x04-fender-bender"},"1:5":{"score":8.1,"url":"https://www.tvmaze.com/episodes/3061640/dexter-original-sin-1x05-f-is-for-fuck-up"},"1:6":{"score":8.1,"url":"https://www.tvmaze.com/episodes/3061641/dexter-original-sin-1x06-the-joy-of-killing"},"1:7":{"score":8.2,"url":"https://www.tvmaze.com/episodes/3061642/dexter-original-sin-1x07-the-big-bad-body-problem"},"1:8":{"score":8.5,"url":"https://www.tvmaze.com/episodes/3061643/dexter-original-sin-1x08-business-and-pleasure"},"1:9":{"score":8.4,"url":"https://www.tvmaze.com/episodes/3061644/dexter-original-sin-1x09-blood-drive"},"1:10":{"score":8.4,"url":"https://www.tvmaze.com/episodes/3061645/dexter-original-sin-1x10-code-blues"}}};
const episodeCatalog=[
{"season":1,"episode":1,"title":"And in the beginning...","airdate":"2024-12-13","image":"https://static.tvmaze.com/uploads/images/medium_landscape/548/1371701.jpg","description":"Майами, 1991 год. Пока Гарри лежит в больнице, юный Декстер замечает неладное в поведении одной из медсестёр."},
{"season":1,"episode":2,"title":"Kid in a Candy Store","airdate":"2024-12-20","image":"https://static.tvmaze.com/uploads/images/medium_landscape/548/1371702.jpg","description":"Декстер начинает стажировку в отделе криминалистики полиции Майами. Возможность изучать настоящие места преступлений оказывается для него настоящим подарком."},
{"season":1,"episode":3,"title":"Miami Vice","airdate":"2024-12-20","image":"https://static.tvmaze.com/uploads/images/medium_landscape/548/1371703.jpg"},
{"season":1,"episode":4,"title":"Fender Bender","airdate":"2024-12-27","image":"https://static.tvmaze.com/uploads/images/medium_landscape/550/1376882.jpg"},
{"season":1,"episode":5,"title":"F is for Fuck Up","airdate":"2025-01-03","image":"https://static.tvmaze.com/uploads/images/medium_landscape/550/1375476.jpg"},
{"season":1,"episode":6,"title":"The Joy of Killing","airdate":"2025-01-10","image":"https://static.tvmaze.com/uploads/images/medium_landscape/551/1378319.jpg"},
{"season":1,"episode":7,"title":"The Big Bad Body Problem","airdate":"2025-01-24","image":"https://static.tvmaze.com/uploads/images/medium_landscape/553/1383360.jpg"},
{"season":1,"episode":8,"title":"Business and Pleasure","airdate":"2025-01-31","image":"https://static.tvmaze.com/uploads/images/medium_landscape/554/1385432.jpg"},
{"season":1,"episode":9,"title":"Blood Drive","airdate":"2025-02-07","image":"https://static.tvmaze.com/uploads/images/medium_landscape/555/1387646.jpg"},
{"season":1,"episode":10,"title":"Code Blues","airdate":"2025-02-14","image":"https://static.tvmaze.com/uploads/images/medium_landscape/556/1390488.jpg"}
];
// Editorial markers by season:episode — category, spoiler-free note code and TVmaze episode ID.
const storyMarkers = {
  '1:1':['key','A',3003167],
  '1:2':['important','d',3038050],
  '1:5':['key','D',3061640],
  '1:7':['key','M',3061642],
  '1:8':['important','d',3061643],
  '1:9':['important','b',3061644],
  '1:10':['key','F',3061645]
};
