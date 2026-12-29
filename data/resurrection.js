// TVmaze (CC BY-SA), IMDb via Cinemeta
const episodeTitlesRu=[], importanceCatalog={};
const externalRatingData={"series":{"imdb":{"id":"tt33043892","score":9}},"episodeSource":"TVmaze","episodes":{"1:1":{"score":8.3,"url":"https://www.tvmaze.com/episodes/3219795/dexter-resurrection-1x01-a-beating-heart"},"1:2":{"score":8.7,"url":"https://www.tvmaze.com/episodes/3221095/dexter-resurrection-1x02-camera-shy"},"1:3":{"score":8.5,"url":"https://www.tvmaze.com/episodes/3221120/dexter-resurrection-1x03-backseat-driver"},"1:4":{"score":8.9,"url":"https://www.tvmaze.com/episodes/3221121/dexter-resurrection-1x04-call-me-red"},"1:5":{"score":8.7,"url":"https://www.tvmaze.com/episodes/3221122/dexter-resurrection-1x05-murder-horny"},"1:6":{"score":8.9,"url":"https://www.tvmaze.com/episodes/3221123/dexter-resurrection-1x06-cats-mouse"},"1:7":{"score":8.8,"url":"https://www.tvmaze.com/episodes/3221124/dexter-resurrection-1x07-course-correction"},"1:8":{"score":8.8,"url":"https://www.tvmaze.com/episodes/3221125/dexter-resurrection-1x08-the-kill-room-where-it-happens"},"1:9":{"score":9,"url":"https://www.tvmaze.com/episodes/3221126/dexter-resurrection-1x09-touched-by-an-angel"},"1:10":{"score":9.2,"url":"https://www.tvmaze.com/episodes/3221127/dexter-resurrection-1x10-and-justice-for-all"},"2:1":{"score":8.6,"url":"https://www.tvmaze.com/episodes/3748281/dexter-resurrection-2x01-risky-business"},"2:2":{"score":8.5,"url":"https://www.tvmaze.com/episodes/3786605/dexter-resurrection-2x02-fallen"},"2:3":{"score":8.7,"url":"https://www.tvmaze.com/episodes/3786606/dexter-resurrection-2x03-live-free-and-die"},"2:4":{"score":8.7,"url":"https://www.tvmaze.com/episodes/3791165/dexter-resurrection-2x04-young-blood"},"2:5":{"score":8.8,"url":"https://www.tvmaze.com/episodes/3791166/dexter-resurrection-2x05-out-of-the-past"},"2:6":{"score":8.3,"url":"https://www.tvmaze.com/episodes/3791167/dexter-resurrection-2x06-panic-attack"},"2:7":{"score":8.7,"url":"https://www.tvmaze.com/episodes/3791168/dexter-resurrection-2x07-game-on"},"2:8":{"score":8.6,"url":"https://www.tvmaze.com/episodes/3791169/dexter-resurrection-2x08-rule-number-one"},"2:9":{"score":9,"url":"https://www.tvmaze.com/episodes/3791170/dexter-resurrection-2x09-credit-where-credit-is-due"}}};
const episodeCatalog=[
{"season":1,"episode":1,"title":"A Beating Heart…","airdate":"2025-07-11","image":"https://static.tvmaze.com/uploads/images/medium_landscape/578/1447065.jpg","description":"Очнувшись после десяти недель в коме, Декстер узнаёт об отъезде Харрисона в Нью-Йорк. Пока отец восстанавливается, сын пытается начать самостоятельную жизнь."},
{"season":1,"episode":2,"title":"Camera Shy","airdate":"2025-07-11","image":"https://static.tvmaze.com/uploads/images/medium_landscape/578/1447064.jpg","description":"В Нью-Йорке Декстер ищет Харрисона. Ему нужно выяснить, что успели зафиксировать камеры наблюдения в отеле."},
{"season":1,"episode":3,"title":"Backseat Driver","airdate":"2025-07-18","image":"https://static.tvmaze.com/uploads/images/medium_landscape/579/1447886.jpg"},
{"season":1,"episode":4,"title":"Call Me Red","airdate":"2025-07-25","image":"https://static.tvmaze.com/uploads/images/medium_landscape/580/1450171.jpg"},
{"season":1,"episode":5,"title":"Murder Horny","airdate":"2025-08-01","image":"https://static.tvmaze.com/uploads/images/medium_landscape/581/1452709.jpg"},
{"season":1,"episode":6,"title":"Cats & Mouse","airdate":"2025-08-08","image":"https://static.tvmaze.com/uploads/images/medium_landscape/582/1456573.jpg"},
{"season":1,"episode":7,"title":"Course Correction","airdate":"2025-08-15","image":"https://static.tvmaze.com/uploads/images/medium_landscape/583/1459208.jpg"},
{"season":1,"episode":8,"title":"The Kill Room Where It Happens","airdate":"2025-08-22","image":"https://static.tvmaze.com/uploads/images/medium_landscape/586/1465149.jpg"},
{"season":1,"episode":9,"title":"Touched by an Ángel","airdate":"2025-08-29","image":"https://static.tvmaze.com/uploads/images/medium_landscape/586/1465151.jpg"},
{"season":1,"episode":10,"title":"And Justice For All...","airdate":"2025-09-05","image":"https://static.tvmaze.com/uploads/images/medium_landscape/586/1466300.jpg"},
{"season":2,"episode":1,"title":"Risky Business","airdate":"2026-10-30","image":"https://static.tvmaze.com/uploads/images/medium_landscape/648/1621757.jpg"},
{"season":2,"episode":2,"title":"Fallen","airdate":"2026-11-06","image":"https://static.tvmaze.com/uploads/images/medium_landscape/650/1625144.jpg"},
{"season":2,"episode":3,"title":"Live Free and Die","airdate":"2026-11-13","image":"https://static.tvmaze.com/uploads/images/medium_landscape/651/1628300.jpg"},
{"season":2,"episode":4,"title":"Young Blood","airdate":"2026-11-20","image":"https://static.tvmaze.com/uploads/images/medium_landscape/652/1631211.jpg"},
{"season":2,"episode":5,"title":"Out of the Past","airdate":"2026-11-27","image":"https://static.tvmaze.com/uploads/images/medium_landscape/653/1634310.jpg"},
{"season":2,"episode":6,"title":"Panic Attack","airdate":"2026-12-04","image":"https://static.tvmaze.com/uploads/images/medium_landscape/655/1637589.jpg"},
{"season":2,"episode":7,"title":"Game On","airdate":"2026-12-11","image":"https://static.tvmaze.com/uploads/images/medium_landscape/657/1642695.jpg"},
{"season":2,"episode":8,"title":"Rule Number One","airdate":"2026-12-18","image":"https://static.tvmaze.com/uploads/images/medium_landscape/658/1646342.jpg"},
{"season":2,"episode":9,"title":"Credit Where Credit Is Due","airdate":"2026-12-25","image":"https://static.tvmaze.com/uploads/images/medium_landscape/659/1647778.jpg"},
{"season":2,"episode":10,"title":"Now You See Me","airdate":"2027-01-01","image":"assets/shows/resurrection.jpg"}
];
// Editorial markers by season:episode — category, spoiler-free note code and TVmaze episode ID.
const storyMarkers = {
  '1:1':['key','P',3219795],
  '1:3':['important','c',3221120],
  '1:4':['key','M',3221121],
  '1:6':['important','m',3221123],
  '1:8':['key','M',3221125],
  '1:9':['important','b',3221126],
  '1:10':['key','F',3221127],
  '2:1':['key','A',3748281],
  '2:3':['important','m',3786606],
  '2:5':['key','D',3791166],
  '2:7':['important','p',3791168],
  '2:8':['key','M',3791169],
  '2:9':['important','b',3791170],
  '2:10':['key','F',3791179]
};
