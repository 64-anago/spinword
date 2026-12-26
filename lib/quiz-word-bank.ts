import type { PartOfSpeech } from "./types";

export type BankWord = {
  spelling: string;
  meaning: string;
  partOfSpeech: PartOfSpeech;
  pronunciation: string;
  concept: string;
};

// Each entry has a Japanese translation. Shared concepts identify close synonyms.
type Row = [string, string, string, string?];
const rows: Partial<Record<PartOfSpeech, Row[]>> = {
  noun: [
    ["cat","猫","kæt"], ["dog","犬","dɒɡ"], ["bird","鳥","bɜːd"], ["fish","魚","fɪʃ"],
    ["horse","馬","hɔːs"], ["mouse","ネズミ","maʊs"], ["house","家","haʊs"], ["school","学校","skuːl"],
    ["book","本","bʊk"], ["chair","椅子","tʃeə"], ["table","テーブル","teɪbəl"], ["door","扉","dɔː"],
    ["window","窓","wɪndəʊ"], ["garden","庭","ɡɑːdən"], ["river","川","rɪvə"], ["mountain","山","maʊntɪn"],
    ["sea","海","siː"], ["sky","空","skaɪ"], ["cloud","雲","klaʊd"], ["rain","雨","reɪn"],
    ["snow","雪","snəʊ"], ["stone","石","stəʊn"], ["tree","木","triː"], ["flower","花","flaʊə"],
    ["leaf","葉","liːf"], ["seed","種","siːd"], ["bread","パン","bred"], ["milk","牛乳","mɪlk"],
    ["water","水","wɔːtə"], ["apple","リンゴ","æpəl"], ["orange","オレンジ","ɒrɪndʒ"],
    ["chairman","議長","tʃeəmən"], ["friend","友人","frend"], ["family","家族","fæməli"],
    ["teacher","教師","tiːtʃə"], ["student","学生","stjuːdənt"], ["doctor","医師","dɒktə"],
    ["city","都市","sɪti"], ["village","村","vɪlɪdʒ"], ["road","道路","rəʊd"], ["bridge","橋","brɪdʒ"],
    ["train","列車","treɪn"], ["plane","飛行機","pleɪn"], ["ship","船","ʃɪp"],
    ["hand","手","hænd"], ["head","頭","hed"], ["heart","心臓","hɑːt"], ["voice","声","vɔɪs"],
    ["time","時間","taɪm"], ["day","日","deɪ"], ["night","夜","naɪt"], ["light","光","laɪt"],
    ["sound","音","saʊnd"], ["color","色","kʌlə"], ["shape","形","ʃeɪp"], ["question","質問","kwestʃən"],
  ],
  verb: [
    ["run","走る","rʌn"], ["walk","歩く","wɔːk"], ["swim","泳ぐ","swɪm"], ["fly","飛ぶ","flaɪ"],
    ["jump","跳ぶ","dʒʌmp"], ["sit","座る","sɪt"], ["stand","立つ","stænd"], ["sleep","眠る","sliːp"],
    ["wake","目覚める","weɪk"], ["eat","食べる","iːt"], ["drink","飲む","drɪŋk"], ["cook","料理する","kʊk"],
    ["read","読む","riːd"], ["write","書く","raɪt"], ["speak","話す","spiːk"], ["listen","聞く","lɪsən"],
    ["see","見る","siː"], ["look","目を向ける","lʊk"], ["open","開ける","əʊpən"], ["close","閉じる","kləʊz"],
    ["give","与える","ɡɪv"], ["take","取る","teɪk"], ["buy","買う","baɪ"], ["sell","売る","sel"],
    ["send","送る","send"], ["bring","持ってくる","brɪŋ"], ["build","建てる","bɪld"], ["break","壊す","breɪk"],
    ["draw","描く","drɔː"], ["sing","歌う","sɪŋ"], ["dance","踊る","dɑːns"], ["laugh","笑う","lɑːf"],
    ["cry","泣く","kraɪ"], ["teach","教える","tiːtʃ"], ["learn","学ぶ","lɜːn"], ["remember","覚えている","rɪmembə"],
    ["forget","忘れる","fəɡet"], ["choose","選ぶ","tʃuːz"], ["help","助ける","help"], ["find","見つける","faɪnd"],
    ["gather","集める","ɡæðə"], ["carry","運ぶ","kæri"], ["grow","成長する","ɡrəʊ"], ["wait","待つ","weɪt"],
  ],
  adjective: [
    ["bright","明るい","braɪt"], ["dark","暗い","dɑːk"], ["large","大きい","lɑːdʒ","big"],
    ["big","大きい","bɪɡ","big"], ["small","小さい","smɔːl"], ["long","長い","lɒŋ"], ["short","短い","ʃɔːt"],
    ["fast","速い","fɑːst","fast"], ["quick","素早い","kwɪk","fast"], ["slow","遅い","sləʊ"],
    ["hot","熱い","hɒt"], ["cold","冷たい","kəʊld"], ["warm","暖かい","wɔːm"], ["cool","涼しい","kuːl"],
    ["happy","幸せな","hæpi","happy"], ["glad","うれしい","ɡlæd","happy"], ["sad","悲しい","sæd"],
    ["kind","親切な","kaɪnd"], ["calm","穏やかな","kɑːm"], ["quiet","静かな","kwaɪət"],
    ["loud","音が大きい","laʊd"], ["strong","強い","strɒŋ"], ["weak","弱い","wiːk"],
    ["young","若い","jʌŋ"], ["old","古い","əʊld"], ["new","新しい","njuː"], ["easy","簡単な","iːzi"],
    ["hard","難しい","hɑːd"], ["rich","裕福な","rɪtʃ"], ["poor","貧しい","pʊə"],
    ["clean","きれいな","kliːn"], ["dirty","汚れた","dɜːti"], ["safe","安全な","seɪf"],
    ["busy","忙しい","bɪzi"], ["common","一般的な","kɒmən"], ["rare","珍しい","reə"],
    ["early","早い","ɜːli"], ["late","遅い","leɪt"], ["heavy","重い","hevi"], ["light","軽い","laɪt"],
    ["soft","柔らかい","sɒft"], ["rough","ざらざらした","rʌf"], ["smooth","滑らかな","smuːð"],
    ["beautiful","美しい","bjuːtɪfəl"], ["ugly","醜い","ʌɡli"], ["useful","役に立つ","juːsfəl"],
  ],
  adverb: [
    ["quickly","素早く","kwɪkli"], ["slowly","ゆっくり","sləʊli"], ["always","いつも","ɔːlweɪz"],
    ["never","決してない","nevə"], ["often","しばしば","ɒfən"], ["sometimes","時々","sʌmtaɪmz"],
    ["here","ここに","hɪə"], ["there","そこに","ðeə"], ["soon","まもなく","suːn"],
    ["already","すでに","ɔːlredi"], ["together","一緒に","təɡeðə"], ["alone","一人で","ələʊn"],
    ["carefully","注意深く","keəfəli"], ["easily","簡単に","iːzəli"], ["perhaps","おそらく","pəhæps"],
    ["almost","ほとんど","ɔːlməʊst"], ["very","とても","veri"], ["again","再び","əɡen"],
  ],
};
export const quizWordBank: BankWord[] = Object.entries(rows).flatMap(([partOfSpeech, items]) =>
  items.map(([spelling, meaning, pronunciation, concept]) => ({
    spelling, meaning, pronunciation, partOfSpeech: partOfSpeech as PartOfSpeech,
    concept: concept ?? `${partOfSpeech}:${spelling}`,
  })));
