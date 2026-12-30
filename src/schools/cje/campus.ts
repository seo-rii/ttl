import type { Campus } from '../../lib/campus/drawing.ts';

/**
 * Drawn by scripts/campus.ts from campus.json and OpenStreetMap, whose data is available under the
 * Open Database License: https://www.openstreetmap.org/copyright
 */
const campus: Campus = {
	width: 1900,
	height: 1441,
	buildings: [
		{"code":"음","parts":[{"height":35,"roof":"556,145 631,170 654,130 637,125 641,103 754,88 767,151 821,144 803,67 814,55 794,44 732,50 735,67 594,80 600,118 576,110"}]},
		{"code":"예","parts":[{"height":35,"roof":"671,319 688,386 880,357 861,285 792,295 767,199 694,210 721,311"}]},
		{"code":"미","parts":[{"height":35,"roof":"567,252 596,394 524,402 495,260"}]},
		{"parts":[{"height":19,"roof":"1722,571 1738,631 1767,627 1751,567"}]},
		{"code":"테니스장","parts":[{"height":0,"roof":"1493,582 1523,728 1744,703 1710,556"}]},
		{"code":"본","parts":[{"height":35,"roof":"1118,691 1124,723 1316,703 1309,663 1292,665 1286,632 1342,626 1332,570 1051,600 1061,659 1192,645 1199,682"}]},
		{"code":"문","parts":[{"height":35,"roof":"434,677 453,760 826,712 769,462 516,495 539,593 731,568 746,636"}]},
		{"parts":[{"height":19,"roof":"1602,709 1607,735 1694,726 1689,699"}]},
		{"parts":[{"height":19,"roof":"1249,746 1255,779 1351,768 1344,736"}]},
		{"parts":[{"height":35,"roof":"232,713 258,814 354,800 349,781 406,772 385,691"}]},
		{"code":"도","parts":[{"height":35,"roof":"41,747 67,865 171,852 165,825 254,814 243,765 158,775 149,733"}]},
		{"code":"운동장","parts":[{"height":0,"roof":"1031,837 1071,1083 1557,1038 1517,791"}]},
		{"code":"대","parts":[{"height":35,"roof":"652,928 662,979 864,957 879,1037 958,1028 936,915 889,890 676,915 674,926"}]},
		{"code":"실","parts":[{"height":35,"roof":"261,940 279,1028 400,1014 396,992 577,971 563,905"}]},
		{"code":"정","parts":[{"height":35,"roof":"702,1125 719,1193 980,1154 962,1086"}]},
		{"code":"수","parts":[{"height":35,"roof":"1452,1157 1466,1222 1601,1205 1587,1141"}]},
		{"code":"체","parts":[{"height":35,"roof":"1113,1135 1139,1260 1439,1225 1413,1099"}]},
		{"code":"연","parts":[{"height":35,"roof":"396,1160 420,1257 636,1226 613,1130"}]},
		{"parts":[{"height":19,"roof":"727,1238 742,1296 808,1286 794,1229"}]},
		{"parts":[{"height":35,"roof":"920,1243 933,1292 1037,1276 1024,1228"}]},
		{"parts":[{"height":35,"roof":"742,1280 750,1314 917,1289 908,1255"}]},
		{"code":"학","parts":[{"height":35,"roof":"129,1203 156,1347 238,1339 233,1314 268,1311 284,1299 301,1278 304,1255 318,1246 309,1199 348,1195 345,1180"}]},
		{"parts":[{"height":19,"roof":"511,1306 606,1299 610,1328 515,1335"}]},
		{"parts":[{"height":19,"roof":"438,1313 442,1341 515,1335 511,1306"}]}
	],
	names: {
		"본": ["대학본부","University Administration"],
		"문": ["교육문화관","Education and Culture Hall"],
		"대": ["교육대학원","Graduate School of Education"],
		"도": ["도서관","Library"],
		"정": ["교육정보관","Education Information Hall"],
		"연": ["교육연구원","Institute of Education"],
		"예": ["예술관","Arts Hall"],
		"실": ["실과관","Practical Arts Hall"],
		"미": ["미술관","Fine Arts Hall"],
		"음": ["음악관","Music Hall"],
		"학": ["학생회관","Student Hall"],
		"체": ["체육관","Gymnasium"],
		"수": ["수영안전교육관","Aquatics and Safety Center"],
		"테니스장": ["테니스장","Tennis Courts"],
		"운동장": ["운동장","Athletic Field"]
	},
	ground: {
		traced: true,
		land: [
			"1622,1250 197,1417 144,1398 101,1083 24,941 26,762 388,680 398,562 434,416 486,287 539,134 584,96 857,70 925,490 1019,515 1876,403"
		],
		parking: [
			"607,856 620,924 914,889 900,821"
		],
		grass: [
			"1031,837 1071,1083 1557,1038 1517,791"
		],
		courts: [
			"1431,1064 1454,1168 1562,1155 1539,1051",
			"1493,582 1523,728 1744,703 1710,556"
		],
		roads: [
			{"width":6,"path":"633,1131 668,1124"},
			{"width":8,"path":"853,67 729,77"}
		]
	},
	landmarks: [

	],
	attribution: {"text":"© OpenStreetMap","href":"https://www.openstreetmap.org/copyright"}
};

export default campus;
