/* ============================================================
   이대부속초등학교 · AI·에듀테크 활용 약속
   [내용 한곳 모음 파일: content.js]
   앞으로 학교명, 교표, 배지, 만화, 설명, 미션, 약속을 고칠 때
   이 파일만 수정하면 화면과 PNG 다짐서에 모두 반영됩니다.
   ※ 그림·음성 경로는 맨 앞에 / 없이 상대 경로로 적어 주세요.
      예: "images/emblem.png", "images/cut1.png"
   ※ 생성형 AI로 만든 그림·목소리에는 isAiGenerated: true 를
      적어 주면 바로 아래에 작은 회색 글씨 '생성형 AI로 제작'이 뜹니다.
   ============================================================ */

window.APP_CONTENT = {
  // 기본 정보
  schoolName: "이대부속초등학교",
  appTitle: "AI·에듀테크 활용 약속",
  conceptTitle: "드림팀 라커룸 작전판",
  leagueName: "페어플레이 리그",
  sourceNotice:
    "서울특별시교육청 「AI·에듀테크 공교육 도입 및 활용 가이드라인」을 바탕으로 만들었습니다.",
  privacyNotice:
    "이름·서명·진행 상황은 어디에도 저장하거나 보내지 않아요.",

  // 교표 자리 (나중에 그림 경로를 넣으면 자동으로 표시됩니다)
  emblem: {
    label: "교표",
    src: "images/emblem.png",
    alt: "이대부속초등학교 교표",
    isAiGenerated: false,
  },

  // 다짐서(선수 계약서) 문구
  certificate: {
    kicker: "이대부속초등학교 · AI·에듀테크 페어플레이 리그",
    title: "AI·에듀테크 활용 약속 다짐서",
    motto:
      "나는 5대 핵심 가치(주도성·합목적성·포용성·안전성·투명성)를 지키며 AI·에듀테크를 바르게 활용할 것을 다짐합니다.",
    downloadFileName: "이대부속초등학교_AI에듀테크_활용약속_다짐서.png",
  },

  // 5대 핵심 가치 (가치마다 만화 → 설명 → 미션 → 약속 → 배지)
  // ※ comic.panels 와 mission 이 비어 있으면 자동으로 건너뛰고 '설명'부터 시작합니다.
  values: [
    {
      id: "agency",
      order: 1,
      name: "주도성",
      shortName: "주도성",
      color: "#1DB96E", // 프레시 에메랄드 그린
      badge: {
        label: "주도성",
        src: "images/badge-agency.png",
        alt: "주도성 배지",
        isAiGenerated: true,
      },
      // 만화 자리: panels 배열에 그림을 넣으면 만화 단계가 자동으로 열립니다.
      // 각 항목 예: { src: "images/agency-1.png", caption: "1컷 설명", isAiGenerated: true }
      comic: {
        panels: [
          {
            src: "images/agency-1.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "크롬북으로 찾으니까 답이 금방 나오네!",
            caption: "크롬북으로 자료를 찾는 민준",
            isAiGenerated: true,
          },
          {
            src: "images/agency-2.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "음, 이 내용 그대로 공책에 옮겨 적을까?",
            caption: "확인 없이 그대로 옮겨 적으려는 민준",
            isAiGenerated: true,
          },
          {
            src: "images/agency-3.jpg",
            speaker: "지우",
            speakerRole: "friend",
            dialogue: "잠깐, 책으로 맞는지 같이 확인해 보자!",
            caption: "교과서를 펼쳐 함께 확인하자고 돕는 지우",
            isAiGenerated: true,
          },
          {
            src: "images/agency-4.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "휴, 다행이다! 확인해서 고치길 잘했어.",
            caption: "교과서로 확인한 뒤 공책에 적는 민준",
            isAiGenerated: true,
          },
        ],
      },
      // 설명
      description: "기술은 도구일 뿐, 생각하고 결정하는 주인은 나예요.",
      // 미션 자리: 아래 주석 형식으로 넣으면 미션 단계가 자동으로 열립니다.
      // mission: {
      //   question: "문제 내용",
      //   options: [
      //     { label: "보기 1", correct: false, feedback: "안내 문구" },
      //     { label: "보기 2", correct: true, feedback: "정답 안내" },
      //   ],
      // }
      mission: {
        type: "select-check",
        tag: "미션",
        title: "AI 답변에서 다시 확인할 말 찾기",
        situation: "과학 시간, AI가 꿀벌에 대한 답변 5줄을 알려 주었어요.",
        instruction: "그대로 믿기 어렵고 책이나 선생님께 꼭 확인해야 할 문장만 눌러 표시해요.",
        windowTitle: "AI 도우미 · 질문과 답변",
        promptText: "꿀벌이 자연에 주는 도움",
        items: [
          {
            emoji: "🐝",
            text: "꿀벌은 꽃가루를 옮겨 열매가 맺히게 도와줘요.",
            correct: false,
          },
          {
            emoji: "🍯",
            text: "꿀벌 한 마리는 평생 동안 꿀 10kg을 만들어요.",
            correct: true,
          },
          {
            emoji: "🌸",
            text: "꿀벌은 꽃의 향기와 색을 보고 꽃을 찾아가요.",
            correct: false,
          },
          {
            emoji: "❄️",
            text: "꿀벌은 눈이 오는 한겨울에도 매일 꽃을 찾으러 다녀요.",
            correct: true,
          },
          {
            emoji: "🌼",
            text: "꿀을 모은 꿀벌은 춤을 춰서 친구들에게 방향을 알려 줘요.",
            correct: false,
          },
        ],
        hint: "숫자가 지나치게 크거나 계절에 어긋나는 말이 있는지 다시 읽어 보세요!",
        learned: "AI의 답변도 그대로 믿지 않고, 책으로 확인하거나 선생님께 여쭤보며 스스로 판단해요.",
      },
      // 약속 (3개)
      promises: [
        { text: "디벗과 에듀테크를 쓰기 전에 스스로 먼저 생각하겠습니다.", ref: "(활용 전·40쪽)" },
        { text: "찾은 정보가 맞는지 책으로 확인하거나 선생님께 여쭤보겠습니다.", ref: "(활용 중·40쪽)" },
        { text: "학습 기록을 보며 내가 성장한 과정을 확인하겠습니다.", ref: "(활용 후·41쪽)" },
      ],
    },
    {
      id: "purpose",
      order: 2,
      name: "합목적성",
      shortName: "합목적성",
      color: "#8B5CF6", // 로열 라벤더 퍼플
      badge: {
        label: "합목적성",
        src: "images/badge-purpose.png",
        alt: "합목적성 배지",
        isAiGenerated: true,
      },
      comic: {
        panels: [
          {
            src: "images/purpose-1.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "오늘 수업 자료를 크롬북으로 찾아볼까?",
            caption: "크롬북으로 수업 자료를 찾는 민준",
            isAiGenerated: true,
          },
          {
            src: "images/purpose-2.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "오, 옆에 재미있는 게임 영상이 떴네!",
            caption: "재미있는 게임 영상에 눈길이 간 민준",
            isAiGenerated: true,
          },
          {
            src: "images/purpose-3.jpg",
            speaker: "지우",
            speakerRole: "friend",
            dialogue: "잠깐! 지금은 수업 자료 찾을 시간이야.",
            caption: "학습 목표를 떠올려 주는 지우",
            isAiGenerated: true,
          },
          {
            src: "images/purpose-4.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "맞아! 공부부터 끝내고 멋지게 발표할래.",
            caption: "수업 자료에 집중해 공부하는 민준",
            isAiGenerated: true,
          },
        ],
      },
      description: "기술은 나의 배움과 성장을 돕기 위해서만 알맞게 써요.",
      mission: {
        type: "dismiss-notify",
        tag: "미션",
        title: "공부와 상관없는 알림 닫기",
        situation: "수학 시간, 디벗 화면 오른쪽에 알림이 5개나 왔어요.",
        instruction: "수업 알림은 남겨 두고, 공부와 상관없는 알림만 ✕를 눌러 닫아요.",
        windowTitle: "디벗 알림 센터 · 수학 시간",
        items: [
          {
            emoji: "📐",
            text: "수학 수업 방에 새 분수 문제 3개가 올라왔어요.",
            correct: false,
          },
          {
            emoji: "🎮",
            text: "좋아하는 게임 채널에서 새 영상이 방금 나왔어요.",
            correct: true,
          },
          {
            emoji: "📝",
            text: "선생님이 수학 활동지 제출 안내를 보냈어요.",
            correct: false,
          },
          {
            emoji: "🏆",
            text: "오늘 출석만 해도 캐릭터 스티커를 드려요!",
            correct: true,
          },
          {
            emoji: "🎵",
            text: "친구가 쉬는 시간에 같이 들을 노래를 보냈어요.",
            correct: true,
          },
        ],
        hint: "지금 시간은 수학 시간이에요. 오늘 수업 목표에 꼭 필요한 알림인지 생각해 보세요!",
        learned: "재미나 보상이 궁금해도, 지금은 원래의 학습 목표에 맞게 디벗을 써요.",
      },
      promises: [
        { text: "수업을 위한 학습 도구로만 사용하겠다고 다짐하겠습니다.", ref: "(활용 전·40쪽)" },
        { text: "단순한 재미가 아니라 원래의 학습 목표에 맞게 활용하겠습니다.", ref: "(활용 중·40쪽)" },
        { text: "학습 목적 없이 무분별하게 사용하지 않겠습니다.", ref: "(활용 후·41쪽)" },
      ],
    },
    {
      id: "inclusion",
      order: 3,
      name: "포용성",
      shortName: "포용성",
      color: "#38BDF8", // 클리어 스카이 블루
      badge: {
        label: "포용성",
        src: "images/badge-inclusion.png",
        alt: "포용성 배지",
        isAiGenerated: true,
      },
      comic: {
        panels: [
          {
            src: "images/inclusion-1.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "다 같이 크롬북으로 모둠 활동을 시작해!",
            caption: "크롬북을 열고 활동을 시작하는 민준과 지우",
            isAiGenerated: true,
          },
          {
            src: "images/inclusion-2.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "내 것부터 빨리 끝내고 먼저 쉴까?",
            caption: "먼저 끝내고 쉬려다 친구를 놓칠 뻔한 민준",
            isAiGenerated: true,
          },
          {
            src: "images/inclusion-3.jpg",
            speaker: "지우",
            speakerRole: "friend",
            dialogue: "화면이 안 넘어가서 혼자 하기 어렵네.",
            caption: "기기 사용이 어려워 고민하는 지우",
            isAiGenerated: true,
          },
          {
            src: "images/inclusion-4.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "내가 옆에서 천천히 같이 눌러 줄게!",
            caption: "함께 도와주며 미소 짓는 민준과 지우",
            isAiGenerated: true,
          },
        ],
      },
      description: "누구도 빠지지 않고 친구 모두가 함께 참여하고 배워요.",
      mission: {
        type: "rewrite-chat",
        tag: "미션",
        title: "속상한 말을 친절한 말로 바꾸기",
        situation: "모둠 채팅방에 친구가 기기 때문에 늦는 상황에서 보낼 말풍선이 5개 떠 있어요.",
        instruction: "친구가 속상할 수 있는 말을 찾아 눌러서 다정한 말로 직접 고쳐 써요.",
        windowTitle: "모둠 활동 채팅방",
        items: [
          {
            emoji: "😊",
            text: "이 화면 버튼 어디 있는지 같이 찾아보자!",
            correct: false,
          },
          {
            emoji: "😤",
            text: "그것도 못 눌러? 그냥 내가 다 할게, 비켜.",
            correct: true,
            suggestion: "어려우면 내가 옆에서 같이 해 줄게.",
          },
          {
            emoji: "🙋",
            text: "모둠 발표 자료는 각자 하나씩 맡으면 어떨까?",
            correct: false,
          },
          {
            emoji: "🙄",
            text: "왜 이렇게 늦게 따라와? 너 때문에 멈췄잖아.",
            correct: true,
            suggestion: "천천히 해도 괜찮아, 어디서 막혔어?",
          },
          {
            emoji: "🤝",
            text: "잠깐 기다릴게, 다 열리면 같이 시작하자.",
            correct: false,
          },
        ],
        hint: "내가 기기를 잘 몰라 늦었을 때, 이 말을 들으면 기분이 어떨지 떠올려 보세요!",
        learned: "기기 사용이 어려운 친구가 있을 때 재촉하지 않고 따뜻한 말로 함께 도와줘요.",
      },
      promises: [
        { text: "선생님·친구와 함께 협력하는 자세를 먼저 준비하겠습니다.", ref: "(활용 전·40쪽)" },
        { text: "기기 사용이 어려운 친구가 있을 때 함께 도와주겠습니다.", ref: "(활용 중·40쪽)" },
        { text: "나 혼자가 아니라 친구들과 함께 성장하도록 노력하겠습니다.", ref: "(활용 후·41쪽)" },
      ],
    },
    {
      id: "safety",
      order: 4,
      name: "안전성",
      shortName: "안전성",
      color: "#FF7A59", // 코랄 오렌지
      badge: {
        label: "안전성",
        src: "images/badge-safety.png",
        alt: "안전성 배지",
        isAiGenerated: true,
      },
      comic: {
        panels: [
          {
            src: "images/safety-1.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "학습 사이트에 들어가서 과제를 해 볼까?",
            caption: "학습 사이트에 접속하는 민준",
            isAiGenerated: true,
          },
          {
            src: "images/safety-2.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "어? 이름이랑 주소를 적으라고 나오네.",
            caption: "개인정보 입력 창을 보고 놀란 민준",
            isAiGenerated: true,
          },
          {
            src: "images/safety-3.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "아차, 개인정보는 함부로 적으면 안 되지!",
            caption: "스스로 손을 멈추고 규칙을 떠올린 민준",
            isAiGenerated: true,
          },
          {
            src: "images/safety-4.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "입력하지 않고 바로 닫아서 정말 안전해!",
            caption: "안전하게 창을 닫고 과제에 집중하는 민준",
            isAiGenerated: true,
          },
        ],
      },
      description: "몸과 마음, 소중한 내 정보를 위험에서 안전하게 지켜요.",
      mission: {
        type: "mask-photo",
        tag: "미션",
        title: "사진 속 개인정보 찾아 가리기",
        situation: "동아리 활동 사진을 학급 앨범에 올리기 전에 미리 보고 있어요.",
        instruction: "사진 속에 보이는 개인정보나 계정 정보만 찾아 눌러 모자이크로 가려요.",
        windowTitle: "학급 앨범 · 사진 미리보기",
        items: [
          {
            emoji: "🏷️",
            text: "옷에 달린 이름표 (학교·학년·이름)",
            correct: true,
            area: "nametag",
          },
          {
            emoji: "🏫",
            text: "교실 뒤쪽 초록색 칠판",
            correct: false,
            area: "board",
          },
          {
            emoji: "📄",
            text: "책상 위 가정통신문 (집 주소·전화번호)",
            correct: true,
            area: "paper",
          },
          {
            emoji: "⚽",
            text: "창가에 놓인 축구공",
            correct: false,
            area: "ball",
          },
          {
            emoji: "🔑",
            text: "크롬북 옆 비밀번호 메모지",
            correct: true,
            area: "memo",
          },
        ],
        hint: "다른 사람이 보고 내 이름, 사는 곳, 연락처, 계정으로 들어올 수 있는 것만 골라 보세요!",
        learned: "소중한 내 개인정보와 계정 정보가 사진이나 화면에 노출되지 않게 먼저 지켜요.",
      },
      promises: [
        { text: "나의 개인정보(이름, 주소, 전화번호 등)와 계정 정보를 노출하거나 입력하지 않겠습니다.", ref: "(활용 전·40쪽)" },
        { text: "수업 중에는 게임·유튜브·SNS 같은 무관한 콘텐츠를 탐색하지 않겠습니다.", ref: "(활용 중·40쪽)" },
        { text: "불편하거나 이상한 콘텐츠를 접하면 선생님이나 부모님께 바로 이야기하겠습니다.", ref: "(활용 후·41쪽)" },
      ],
    },
    {
      id: "transparency",
      order: 5,
      name: "투명성",
      shortName: "투명성",
      color: "#F5B700", // 써니 골드 옐로
      badge: {
        label: "투명성",
        src: "images/badge-transparency.png",
        alt: "투명성 배지",
        isAiGenerated: true,
      },
      comic: {
        panels: [
          {
            src: "images/transparency-1.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "크롬북 자료랑 내 생각을 모아 정리했어.",
            caption: "형광펜과 공책을 정리해 둔 민준",
            isAiGenerated: true,
          },
          {
            src: "images/transparency-2.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "그냥 다 내가 쓴 것처럼 내도 괜찮겠지?",
            caption: "출처를 표시하지 않고 넘길까 고민하는 민준",
            isAiGenerated: true,
          },
          {
            src: "images/transparency-3.jpg",
            speaker: "지우",
            speakerRole: "friend",
            dialogue: "가져온 자료는 출처를 따로 표시해 보자!",
            caption: "출처를 따로 구분하자고 알려 주는 지우",
            isAiGenerated: true,
          },
          {
            src: "images/transparency-4.jpg",
            speaker: "민준",
            speakerRole: "protagonist",
            dialogue: "출처랑 내 생각을 나누니 더 믿음직해!",
            caption: "출처와 내 생각을 색깔로 구분해 표시하는 민준",
            isAiGenerated: true,
          },
        ],
      },
      description: "도움을 받은 곳과 이유를 솔직하게 밝혀 서로 믿어요.",
      mission: {
        type: "drag-source",
        tag: "미션",
        title: "가져온 자료에 정확한 출처 붙이기",
        situation: "발표 슬라이드에 넣은 자료들과 내가 쓴 생각에 출처 딱지가 비어 있어요.",
        instruction: "아래 딱지 중 알맞은 것을 각 자료 카드 위로 끌어다 붙여요.",
        windowTitle: "환경 보호 발표 슬라이드 편집",
        cards: [
          { id: "forest", emoji: "📸", text: "우리 동네 숲 사진" },
          { id: "graph", emoji: "📊", text: "플라스틱 줄이기 그래프" },
          { id: "book", emoji: "📖", text: "책에서 옮겨 적은 문장" },
          { id: "thought", emoji: "💡", text: "내가 쓴 다짐과 느낀 점" },
        ],
        tags: [
          { id: "t-forest", emoji: "📷", text: "국립수목원 누리집 사진", target: "forest" },
          { id: "t-graph", emoji: "🏛️", text: "환경부 어린이 누리집 자료", target: "graph" },
          { id: "t-book", emoji: "📚", text: "어린이 환경 도감 24쪽", target: "book" },
          { id: "t-thought", emoji: "✏️", text: "내가 직접 생각한 내용", target: "thought" },
          { id: "t-wrong", emoji: "🌐", text: "인터넷 검색해서 찾음", target: null },
        ],
        hint: "\"인터넷 검색해서 찾음\"처럼 흐릿한 말 말고, 정확한 기관·책 이름이나 내 생각을 골라 보세요!",
        learned: "가져온 자료의 정확한 출처와 내가 스스로 생각한 부분을 솔직하게 구분해 밝혀요.",
      },
      promises: [
        { text: "선생님께 기기 활용이 허용되는 범위를 미리 안내받겠습니다.", ref: "(활용 전·40쪽)" },
        { text: "결과물에서 가져온 자료의 출처를 정직하게 밝히고 표시하겠습니다.", ref: "(활용 중·40쪽)" },
        { text: "가져온 자료의 출처와 내가 스스로 생각한 부분을 구분해 밝히겠습니다.", ref: "(활용 후·41쪽)" },
      ],
    },
  ],
};
