import { Request, Response } from 'express';
import { getAIService } from '../services/ai.service';
import prisma from '../utils/prisma';
import { findRecentReadings } from '../utils/previous-reading';
import { createUserRateLimiter } from '../utils/user-rate-limit';
import { cleanSpreadText } from '../utils/custom-spread';

// 챗봇은 질문마다 AI를 1회 부른다. 10분에 30회면 대화에는 닿지 않고 반복 호출만 막는다
const allowChat = createUserRateLimiter(30, 10 * 60 * 1000);
// 클라이언트 입력창은 200자. 서버는 여유 있게 자르고 보이지 않는 문자·줄바꿈을 정리한다
const MAX_CHAT_QUESTION_LENGTH = 500;

export const chatWithReading = async (req: Request, res: Response): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({ error: '인증이 필요합니다.' });
      return;
    }

    const { question: rawQuestion, reading, chatHistory } = req.body;
    const question = cleanSpreadText(rawQuestion, MAX_CHAT_QUESTION_LENGTH);

    if (!question) {
      res.status(400).json({ error: '질문을 입력해주세요.' });
      return;
    }

    if (!reading || typeof reading !== 'object') {
      res.status(400).json({ error: '리딩 정보가 필요합니다.' });
      return;
    }

    // 입력 검증을 통과한 요청만 횟수에 센다
    if (!allowChat(req.user.userId)) {
      res.status(429).json({ error: '질문이 너무 많아요. 잠시 뒤에 다시 물어봐 주세요.' });
      return;
    }

    // 사용자 이름과 최근 리딩 3개(지금 보는 리딩 제외)를 함께 조회한다.
    // 이력 조회가 실패해도 챗봇은 이력 없이 답한다
    const userId = req.user.userId;
    const currentReadingId = typeof reading.readingId === 'string' ? reading.readingId : undefined;
    const [user, previousReadings] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { name: true }
      }),
      findRecentReadings(userId, currentReadingId).catch((e: unknown) => {
        console.warn('챗봇 최근 리딩 조회 실패:', e instanceof Error ? e.message : e);
        return null;
      })
    ]);

    const aiService = getAIService();
    const answer = await aiService.chatAboutReading(
      question,
      reading,
      Array.isArray(chatHistory) ? chatHistory : [],
      user?.name || undefined,
      previousReadings
    );

    res.json({
      success: true,
      data: {
        answer
      }
    });
  } catch (error) {
    console.error('Chat 오류:', error);
    res.status(500).json({ error: '답변 생성 중 오류가 발생했습니다.' });
  }
};
