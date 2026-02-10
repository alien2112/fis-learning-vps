const { supabaseAdmin } = require('../config/supabase');
const logger = require('../config/logger');
const gamificationService = require('./gamification.service');

class QuizService {
  /**
   * Create a new quiz
   */
  async createQuiz(quizData) {
    const {
      userId,
      courseId,
      title,
      description,
      subject,
      difficulty = 'medium',
      durationMinutes,
      passingScore = 70.00,
      maxAttempts = null,
      status = 'draft',
      isPublic = false,
      aiGenerated = false,
      aiPrompt = null
    } = quizData;

    try {
      logger.info('Creating quiz', { userId, title, difficulty });

      const { data: quiz, error } = await supabaseAdmin
        .from('quizzes')
        .insert({
          user_id: userId,
          course_id: courseId || null,
          title,
          description,
          subject,
          difficulty,
          duration_minutes: durationMinutes || null,
          passing_score: passingScore,
          max_attempts: maxAttempts,
          status,
          is_public: isPublic,
          ai_generated: aiGenerated,
          ai_prompt: aiPrompt
        })
        .select()
        .single();

      if (error) throw new Error(`Failed to create quiz: ${error.message}`);

      logger.info('Quiz created successfully', { quizId: quiz.id, userId });
      return quiz;
    } catch (error) {
      logger.error('Quiz creation error:', error);
      throw error;
    }
  }

  /**
   * Get quiz by ID with questions and options
   */
  async getQuizById(quizId, userId, includeAnswers = false) {
    try {
      // Get quiz
      const { data: quiz, error: quizError } = await supabaseAdmin
        .from('quizzes')
        .select('*')
        .eq('id', quizId)
        .single();

      if (quizError) throw new Error(`Failed to get quiz: ${quizError.message}`);
      if (!quiz) throw new Error('Quiz not found');

      // Check access permissions
      if (!quiz.is_public && quiz.user_id !== userId) {
        throw new Error('You do not have permission to view this quiz');
      }

      // Get questions with options
      const { data: questions, error: questionsError } = await supabaseAdmin
        .from('questions')
        .select('*, question_options(*)')
        .eq('quiz_id', quizId)
        .order('order_number', { ascending: true });

      if (questionsError) throw new Error(`Failed to get questions: ${questionsError.message}`);

      // Sort options by order_number
      questions.forEach(question => {
        if (question.question_options) {
          question.question_options.sort((a, b) => a.order_number - b.order_number);

          // Hide correct answers unless requested (e.g., for quiz creator or after submission)
          if (!includeAnswers && quiz.user_id !== userId) {
            question.question_options = question.question_options.map(opt => ({
              id: opt.id,
              option_text: opt.option_text,
              order_number: opt.order_number
            }));
          }
        }
      });

      // Always calculate duration based on difficulty and question count
      const questionCount = questions.length || 1;
      const difficulty = quiz.difficulty || 'medium';
      const baseTimePerQuestion = { 'easy': 1, 'medium': 1.5, 'hard': 2 };
      const calculated = Math.ceil(questionCount * (baseTimePerQuestion[difficulty] || 1.5));
      const durationMinutes = Math.max(5, Math.min(120, calculated));

      return {
        ...quiz,
        duration_minutes: durationMinutes,
        questions
      };
    } catch (error) {
      logger.error('Get quiz error:', error);
      throw error;
    }
  }

  /**
   * Get all quizzes with pagination and filters
   */
  async getQuizzes(options = {}) {
    const {
      userId,
      page = 1,
      limit = 20,
      status,
      difficulty,
      courseId,
      isPublic,
      search,
      sortBy = 'created_at',
      sortOrder = 'desc'
    } = options;

    try {
      let query = supabaseAdmin
        .from('quizzes')
        .select('*, courses(id, title)', { count: 'exact' });

      // Apply filters
      if (userId && !isPublic) {
        query = query.eq('user_id', userId);
      } else if (isPublic) {
        query = query.eq('is_public', true);
      }

      if (status) query = query.eq('status', status);
      if (difficulty) query = query.eq('difficulty', difficulty);
      if (courseId) query = query.eq('course_id', courseId);

      if (search) {
        query = query.or(`title.ilike.%${search}%,description.ilike.%${search}%,subject.ilike.%${search}%`);
      }

      // Sorting
      const order = sortOrder === 'asc' ? { ascending: true } : { ascending: false };
      query = query.order(sortBy, order);

      // Pagination
      const offset = (page - 1) * limit;
      query = query.range(offset, offset + limit - 1);

      const { data, error, count } = await query;

      if (error) throw new Error(`Failed to get quizzes: ${error.message}`);

      return {
        quizzes: data || [],
        pagination: {
          page,
          limit,
          total: count || 0,
          totalPages: Math.ceil((count || 0) / limit)
        }
      };
    } catch (error) {
      logger.error('Get quizzes error:', error);
      throw error;
    }
  }

  /**
   * Update quiz
   */
  async updateQuiz(quizId, userId, updates) {
    try {
      // Verify ownership
      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('user_id')
        .eq('id', quizId)
        .single();

      if (!quiz) throw new Error('Quiz not found');
      if (quiz.user_id !== userId) throw new Error('You do not have permission to update this quiz');

      const { data, error } = await supabaseAdmin
        .from('quizzes')
        .update({
          title: updates.title,
          description: updates.description,
          subject: updates.subject,
          difficulty: updates.difficulty,
          duration_minutes: updates.durationMinutes,
          passing_score: updates.passingScore,
          max_attempts: updates.maxAttempts,
          status: updates.status,
          is_public: updates.isPublic
        })
        .eq('id', quizId)
        .select()
        .single();

      if (error) throw new Error(`Failed to update quiz: ${error.message}`);

      logger.info('Quiz updated successfully', { quizId, userId });
      return data;
    } catch (error) {
      logger.error('Quiz update error:', error);
      throw error;
    }
  }

  /**
   * Delete quiz
   */
  async deleteQuiz(quizId, userId) {
    try {
      // Verify ownership
      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('user_id')
        .eq('id', quizId)
        .single();

      if (!quiz) throw new Error('Quiz not found');
      if (quiz.user_id !== userId) throw new Error('You do not have permission to delete this quiz');

      const { error } = await supabaseAdmin
        .from('quizzes')
        .delete()
        .eq('id', quizId);

      if (error) throw new Error(`Failed to delete quiz: ${error.message}`);

      logger.info('Quiz deleted successfully', { quizId, userId });
    } catch (error) {
      logger.error('Quiz delete error:', error);
      throw error;
    }
  }

  /**
   * Add question to quiz
   */
  async addQuestion(questionData) {
    const {
      quizId,
      userId,
      questionType,
      questionText,
      explanation,
      points = 1,
      orderNumber,
      isRequired = true,
      options = []
    } = questionData;

    try {
      // Verify quiz ownership
      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('user_id')
        .eq('id', quizId)
        .single();

      if (!quiz) throw new Error('Quiz not found');
      if (quiz.user_id !== userId) throw new Error('You do not have permission to add questions to this quiz');

      // Get next order number if not provided
      let finalOrderNumber = orderNumber;
      if (!finalOrderNumber) {
        const { data: maxOrder } = await supabaseAdmin
          .from('questions')
          .select('order_number')
          .eq('quiz_id', quizId)
          .order('order_number', { ascending: false })
          .limit(1)
          .single();

        finalOrderNumber = maxOrder ? maxOrder.order_number + 1 : 1;
      }

      // Insert question
      const { data: question, error: questionError } = await supabaseAdmin
        .from('questions')
        .insert({
          quiz_id: quizId,
          question_type: questionType,
          question_text: questionText,
          explanation,
          points,
          order_number: finalOrderNumber,
          is_required: isRequired
        })
        .select()
        .single();

      if (questionError) throw new Error(`Failed to add question: ${questionError.message}`);

      // Add options if provided
      if (options.length > 0) {
        const optionsToInsert = options.map((opt, index) => ({
          question_id: question.id,
          option_text: opt.optionText,
          is_correct: opt.isCorrect || false,
          order_number: opt.orderNumber !== undefined ? opt.orderNumber : index + 1
        }));

        const { error: optionsError } = await supabaseAdmin
          .from('question_options')
          .insert(optionsToInsert);

        if (optionsError) throw new Error(`Failed to add options: ${optionsError.message}`);
      }

      logger.info('Question added to quiz', { questionId: question.id, quizId, userId });

      // Return question with options
      return await this.getQuestionById(question.id, userId);
    } catch (error) {
      logger.error('Add question error:', error);
      throw error;
    }
  }

  /**
   * Get question by ID with options
   */
  async getQuestionById(questionId, userId) {
    try {
      const { data: question, error } = await supabaseAdmin
        .from('questions')
        .select('*, question_options(*)')
        .eq('id', questionId)
        .single();

      if (error) throw new Error(`Failed to get question: ${error.message}`);
      if (!question) throw new Error('Question not found');

      // Sort options
      if (question.question_options) {
        question.question_options.sort((a, b) => a.order_number - b.order_number);
      }

      return question;
    } catch (error) {
      logger.error('Get question error:', error);
      throw error;
    }
  }

  /**
   * Update question
   */
  async updateQuestion(questionId, userId, updates) {
    try {
      // Verify ownership via quiz
      const { data: question } = await supabaseAdmin
        .from('questions')
        .select('quiz_id')
        .eq('id', questionId)
        .single();

      if (!question) throw new Error('Question not found');

      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('user_id')
        .eq('id', question.quiz_id)
        .single();

      if (!quiz || quiz.user_id !== userId) {
        throw new Error('You do not have permission to update this question');
      }

      const { data, error } = await supabaseAdmin
        .from('questions')
        .update({
          question_text: updates.questionText,
          explanation: updates.explanation,
          points: updates.points,
          order_number: updates.orderNumber,
          is_required: updates.isRequired
        })
        .eq('id', questionId)
        .select()
        .single();

      if (error) throw new Error(`Failed to update question: ${error.message}`);

      logger.info('Question updated successfully', { questionId, userId });
      return data;
    } catch (error) {
      logger.error('Question update error:', error);
      throw error;
    }
  }

  /**
   * Delete question
   */
  async deleteQuestion(questionId, userId) {
    try {
      // Verify ownership via quiz
      const { data: question } = await supabaseAdmin
        .from('questions')
        .select('quiz_id')
        .eq('id', questionId)
        .single();

      if (!question) throw new Error('Question not found');

      const { data: quiz } = await supabaseAdmin
        .from('quizzes')
        .select('user_id')
        .eq('id', question.quiz_id)
        .single();

      if (!quiz || quiz.user_id !== userId) {
        throw new Error('You do not have permission to delete this question');
      }

      const { error } = await supabaseAdmin
        .from('questions')
        .delete()
        .eq('id', questionId);

      if (error) throw new Error(`Failed to delete question: ${error.message}`);

      logger.info('Question deleted successfully', { questionId, userId });
    } catch (error) {
      logger.error('Question delete error:', error);
      throw error;
    }
  }

  /**
   * Start a quiz attempt
   */
  async startQuizAttempt(quizId, userId) {
    try {
      // Get quiz details
      const { data: quiz, error: quizError } = await supabaseAdmin
        .from('quizzes')
        .select('*')
        .eq('id', quizId)
        .single();

      if (quizError) throw new Error(`Failed to get quiz: ${quizError.message}`);
      if (!quiz) throw new Error('Quiz not found');

      // Check if quiz is published or user is owner
      if (quiz.status !== 'published' && quiz.user_id !== userId) {
        throw new Error('This quiz is not available');
      }

      // Check if user can access this quiz
      if (!quiz.is_public && quiz.user_id !== userId) {
        throw new Error('You do not have permission to take this quiz');
      }

      // Check max attempts
      if (quiz.max_attempts) {
        const { count } = await supabaseAdmin
          .from('quiz_attempts')
          .select('*', { count: 'exact', head: true })
          .eq('quiz_id', quizId)
          .eq('user_id', userId);

        if (count >= quiz.max_attempts) {
          throw new Error(`Maximum attempts (${quiz.max_attempts}) reached for this quiz`);
        }
      }

      // Get next attempt number
      const { data: lastAttempt } = await supabaseAdmin
        .from('quiz_attempts')
        .select('attempt_number')
        .eq('quiz_id', quizId)
        .eq('user_id', userId)
        .order('attempt_number', { ascending: false })
        .limit(1)
        .single();

      const attemptNumber = lastAttempt ? lastAttempt.attempt_number + 1 : 1;

      // Create attempt
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from('quiz_attempts')
        .insert({
          quiz_id: quizId,
          user_id: userId,
          attempt_number: attemptNumber,
          status: 'in_progress',
          total_points: quiz.total_points,
          total_questions: quiz.total_questions || 0
        })
        .select()
        .single();

      if (attemptError) throw new Error(`Failed to create attempt: ${attemptError.message}`);

      logger.info('Quiz attempt started', { attemptId: attempt.id, quizId, userId, attemptNumber });

      // Return attempt with quiz details (without correct answers)
      const quizWithQuestions = await this.getQuizById(quizId, userId, false);

      // duration_minutes is already calculated by getQuizById based on difficulty + question count
      const durationMinutes = quizWithQuestions.duration_minutes;

      // Calculate exam lock time (when quiz should be auto-submitted)
      const startTime = new Date(attempt.created_at);
      const lockTime = new Date(startTime.getTime() + (durationMinutes * 60 * 1000));

      return {
        ...attempt,
        quiz: quizWithQuestions,
        // Add exam timing information
        examDuration: {
          durationMinutes: durationMinutes,
          durationSeconds: durationMinutes * 60,
          startTime: attempt.created_at,
          lockTime: lockTime.toISOString(),
          timeRemainingSeconds: Math.floor((lockTime.getTime() - Date.now()) / 1000)
        }
      };
    } catch (error) {
      logger.error('Start quiz attempt error:', error);
      throw error;
    }
  }

  /**
   * Submit answer for a question
   */
  async submitAnswer(attemptId, userId, answerData) {
    const { questionId, optionId, answerText } = answerData;

    try {
      // Verify attempt ownership and status
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes(*)')
        .eq('id', attemptId)
        .single();

      if (attemptError) throw new Error(`Failed to get attempt: ${attemptError.message}`);
      if (!attempt) throw new Error('Attempt not found');
      if (attempt.user_id !== userId) throw new Error('You do not have permission to submit answers for this attempt');
      if (attempt.status !== 'in_progress') throw new Error('This attempt is no longer in progress');

      // Get question details
      const { data: question, error: questionError } = await supabaseAdmin
        .from('questions')
        .select('*, question_options(*)')
        .eq('id', questionId)
        .single();

      if (questionError) throw new Error(`Failed to get question: ${questionError.message}`);
      if (!question) throw new Error('Question not found');
      if (question.quiz_id !== attempt.quiz_id) throw new Error('Question does not belong to this quiz');

      // Auto-grade if MCQ or True/False
      let isCorrect = null;
      let pointsEarned = 0;

      if (question.question_type === 'mcq' || question.question_type === 'true_false') {
        const selectedOption = question.question_options.find(opt => opt.id === optionId);
        if (selectedOption) {
          isCorrect = selectedOption.is_correct;
          pointsEarned = isCorrect ? question.points : 0;
        }
      }

      // Insert or update answer
      const { data: answer, error: answerError } = await supabaseAdmin
        .from('quiz_answers')
        .upsert({
          attempt_id: attemptId,
          question_id: questionId,
          option_id: optionId || null,
          answer_text: answerText || null,
          is_correct: isCorrect,
          points_earned: pointsEarned
        }, { onConflict: 'attempt_id,question_id' })
        .select()
        .single();

      if (answerError) throw new Error(`Failed to submit answer: ${answerError.message}`);

      logger.info('Answer submitted', { answerId: answer.id, attemptId, questionId, userId });

      return answer;
    } catch (error) {
      logger.error('Submit answer error:', error);
      throw error;
    }
  }

  /**
   * Submit quiz attempt (finalize and grade) with detailed results
   */
  async submitQuizAttempt(attemptId, userId) {
    try {
      // Get attempt with basic info and answers
      const { data: attempt, error: attemptError } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes(*), quiz_answers(*)')
        .eq('id', attemptId)
        .single();

      if (attemptError) throw new Error(`Failed to get attempt: ${attemptError.message}`);
      if (!attempt) throw new Error('Attempt not found');
      if (attempt.user_id !== userId) throw new Error('You do not have permission to submit this attempt');

      // Always load quiz questions separately to ensure complete data
      const { data: quizQuestions, error: questionsError } = await supabaseAdmin
        .from('questions')
        .select('*, question_options(*)')
        .eq('quiz_id', attempt.quiz_id)
        .order('order_number', { ascending: true });

      if (questionsError) {
        logger.error('Failed to fetch quiz questions:', questionsError);
        throw new Error(`Failed to load quiz questions: ${questionsError.message}`);
      }

      // Use the separately loaded quiz questions
      const allQuestions = quizQuestions || [];

      logger.info('Quiz submission debug', {
        attemptId,
        quizQuestionsCount: allQuestions.length,
        quizAnswersCount: attempt.quiz_answers?.length || 0,
        quizId: attempt.quiz_id
      });

      // Check if attempt is already submitted using atomic update with condition
      const startTime = new Date(attempt.started_at || attempt.created_at);
      const now = new Date();
      const timeSpentSeconds = Math.floor((now - startTime) / 1000);

      // Calculate total points earned
      const totalPointsEarned = attempt.quiz_answers.reduce((sum, answer) => {
        return sum + (answer.points_earned || 0);
      }, 0);

      // Calculate total points from questions
      const calculatedTotalPoints = allQuestions.reduce((sum, q) => sum + (q.points || 1), 0);

      // Calculate score percentage using calculated total points
      const score = calculatedTotalPoints > 0
        ? (totalPointsEarned / calculatedTotalPoints) * 100
        : 0;

      // Update attempt with calculated total points
      const { data: updatedAttempt, error: updateError } = await supabaseAdmin
        .from('quiz_attempts')
        .update({
          status: 'graded',
          score: score.toFixed(2),
          points_earned: totalPointsEarned,
          total_points: calculatedTotalPoints,
          submitted_at: now.toISOString(),
          time_spent_seconds: timeSpentSeconds
        })
        .eq('id', attemptId)
        .eq('status', 'in_progress') // Only update if still in progress
        .select()
        .single();

      if (updateError) {
        // If the update failed, check if it's because the attempt was already submitted
        if (updateError.message.includes('no rows') || updateError.code === 'PGRST116') {
          throw new Error('This attempt has already been submitted');
        }
        throw new Error(`Failed to update attempt: ${updateError.message}`);
      }

      if (!updatedAttempt) {
        throw new Error('This attempt has already been submitted');
      }

      logger.info('Quiz attempt submitted and graded', {
        attemptId,
        userId,
        score,
        timeSpentSeconds,
        passed: updatedAttempt.passed
      });

      // Award points if passed
      if (updatedAttempt.passed) {
        try {
          await gamificationService.addPoints({
            userId,
            transactionType: 'quiz_completed',
            points: totalPointsEarned,
            referenceType: 'quiz_attempt',
            referenceId: attemptId,
            description: `Completed quiz: ${attempt.quizzes.title}`,
            metadata: {
              quizId: attempt.quiz_id,
              score: updatedAttempt.score,
              passed: true
            }
          });

          // Update streak
          await gamificationService.updateStreak(userId);
        } catch (gamificationError) {
          logger.error('Error updating gamification:', gamificationError);
          // Don't fail the quiz submission if gamification fails
        }
      }

      // Build a lookup of user answers by question_id for quick access
      const answersByQuestionId = {};
      for (const answer of attempt.quiz_answers) {
        answersByQuestionId[answer.question_id] = answer;
      }

      logger.info('Processing quiz questions', {
        totalQuestions: allQuestions.length,
        hasAnswers: Object.keys(answersByQuestionId).length
      });

      // Format detailed answers for ALL questions (answered + unanswered)
      const formattedAnswers = allQuestions.map(question => {
        const answer = answersByQuestionId[question.id];
        const correctOption = question.question_options.find(opt => opt.is_correct);

        let yourAnswer = '';
        let correctAnswer = '';
        let isCorrect = false;
        let pointsEarned = 0;
        let selectedOptionId = null;

        // Debug logging for each question
        logger.info('Processing question answer', {
          questionId: question.id,
          questionType: question.question_type,
          hasAnswer: !!answer,
          answerOptionId: answer?.option_id,
          correctOptionId: correctOption?.id,
          optionsCount: question.question_options?.length || 0
        });

        if (answer) {
          // User answered this question
          const userOption = question.question_options.find(opt => opt.id === answer.option_id);
          selectedOptionId = answer.option_id;
          isCorrect = answer.is_correct;
          pointsEarned = answer.points_earned || 0;

          if (question.question_type === 'mcq' || question.question_type === 'multiple_choice' || question.question_type === 'true_false') {
            yourAnswer = userOption ? userOption.option_text : answer.answer_text || 'No answer selected';
            correctAnswer = correctOption ? correctOption.option_text : 'No correct answer specified';
          } else if (question.question_type === 'short_answer') {
            yourAnswer = answer.answer_text || 'No answer provided';
            correctAnswer = 'Grading pending for short answer';
          }
        } else {
          // User did NOT answer this question
          yourAnswer = 'Not answered';
          if (question.question_type === 'mcq' || question.question_type === 'multiple_choice' || question.question_type === 'true_false') {
            correctAnswer = correctOption ? correctOption.option_text : 'No correct answer specified';
          } else if (question.question_type === 'short_answer') {
            correctAnswer = 'Grading pending for short answer';
          }
        }

        const formattedAnswer = {
          questionId: question.id,
          question: question.question_text,
          yourAnswer,
          correctAnswer,
          isCorrect,
          questionType: question.question_type,
          explanation: question.explanation,
          points: question.points,
          pointsEarned,
          selectedOptionId,
          correctOptionId: correctOption ? correctOption.id : null,
          options: question.question_options
            .sort((a, b) => a.order_number - b.order_number)
            .map(opt => ({
              id: opt.id,
              text: opt.option_text,
              isCorrect: opt.is_correct
            }))
        };

        // Debug log for each answer
        logger.info('Formatted answer', {
          questionId: question.id,
          hasAnswer: !!answer,
          yourAnswer,
          correctAnswer,
          isCorrect,
          optionsCount: formattedAnswer.options.length
        });

        return formattedAnswer;
      });

      // Debug log for final answers array
      logger.info('Final formatted answers', {
        totalQuestions: allQuestions.length,
        formattedAnswersCount: formattedAnswers.length,
        sampleAnswer: formattedAnswers[0]
      });

      // Calculate statistics using ALL questions
      const totalQuestions = allQuestions.length;
      const correctCount = formattedAnswers.filter(a => a.isCorrect === true).length;
      const unansweredCount = formattedAnswers.filter(a => a.yourAnswer === 'Not answered').length;
      const wrongCount = totalQuestions - correctCount - unansweredCount;
      const scorePercent = parseFloat(updatedAttempt.score);

      // Return comprehensive result object in format Flutter expects
      return {
        // Basic attempt info
        attempt: {
          id: updatedAttempt.id,
          quizId: updatedAttempt.quiz_id,
          score: parseFloat(updatedAttempt.score),
          max_score: calculatedTotalPoints,
          percentage: scorePercent,
          passed: updatedAttempt.passed,
          status: updatedAttempt.status,
          attemptNumber: updatedAttempt.attempt_number,
          createdAt: updatedAttempt.created_at,
          completedAt: updatedAttempt.submitted_at || updatedAttempt.updated_at,
          timeTaken: timeSpentSeconds
        },

        // Quiz info
        quiz: {
          id: attempt.quizzes.id,
          title: attempt.quizzes.title,
          description: attempt.quizzes.description,
          subject: attempt.quizzes.subject,
          difficulty: attempt.quizzes.difficulty,
          durationMinutes: attempt.quizzes.duration_minutes,
          totalPoints: allQuestions.reduce((sum, q) => sum + (q.points || 1), 0),
          passingScore: attempt.quizzes.passing_score
        },

        // Detailed results (format Flutter expects)
        max_score: calculatedTotalPoints,
        percentage: scorePercent,
        score: scorePercent,
        correctAnswers: correctCount,
        wrongAnswers: wrongCount,
        unanswered: unansweredCount,
        totalQuestions,
        pointsEarned: totalPointsEarned,
        passed: updatedAttempt.passed,
        timeTaken: timeSpentSeconds,

        // Detailed answers with explanations for ALL questions
        answers: formattedAnswers,

        // Statistics for UI
        statistics: {
          totalQuestions,
          correctCount,
          wrongCount,
          unansweredCount,
          scorePercent: Math.round(scorePercent),
          timeSpent: timeSpentSeconds,
          averageTimePerQuestion: totalQuestions > 0
            ? Math.floor(timeSpentSeconds / totalQuestions)
            : 0
        }
      };
    } catch (error) {
      logger.error('Submit quiz attempt error:', error);
      throw error;
    }
  }

  /**
   * Get attempt details with answers
   */
  async getAttemptById(attemptId, userId, includeCorrectAnswers = false) {
    try {
      const { data: attempt, error } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes(*), quiz_answers(*, questions(*, question_options(*)))')
        .eq('id', attemptId)
        .single();

      if (error) throw new Error(`Failed to get attempt: ${error.message}`);
      if (!attempt) throw new Error('Attempt not found');

      // Check permissions
      if (attempt.user_id !== userId && attempt.quizzes.user_id !== userId) {
        throw new Error('You do not have permission to view this attempt');
      }

      // Filter correct answers if not authorized
      if (!includeCorrectAnswers && attempt.status === 'in_progress') {
        attempt.quiz_answers = attempt.quiz_answers.map(answer => ({
          ...answer,
          is_correct: null,
          questions: {
            ...answer.questions,
            question_options: answer.questions.question_options.map(opt => ({
              id: opt.id,
              option_text: opt.option_text,
              order_number: opt.order_number
            }))
          }
        }));
      }

      return attempt;
    } catch (error) {
      logger.error('Get attempt error:', error);
      throw error;
    }
  }

  /**
   * Get user's attempts for a quiz
   */
  async getUserAttempts(userId, quizId = null) {
    try {
      let query = supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes(id, title, difficulty)')
        .eq('user_id', userId);

      if (quizId) {
        query = query.eq('quiz_id', quizId);
      }

      query = query.order('created_at', { ascending: false });

      const { data, error } = await query;

      if (error) throw new Error(`Failed to get attempts: ${error.message}`);

      return data || [];
    } catch (error) {
      logger.error('Get user attempts error:', error);
      throw error;
    }
  }
/**
   * Get exam review with formatted answers for UI
   */
  async getExamReview(attemptId, userId) {
    try {
      // Get attempt with all answers AND all quiz questions
      const { data: attempt, error } = await supabaseAdmin
        .from('quiz_attempts')
        .select('*, quizzes(*, questions(*, question_options(*))), quiz_answers(*, questions(*, question_options(*)))')
        .eq('id', attemptId)
        .single();

      if (error) throw new Error(`Failed to get attempt: ${error.message}`);
      if (!attempt) throw new Error('Attempt not found');

      // Check permissions - user can review their own attempts or parents can review children's attempts
      if (attempt.user_id !== userId) {
        throw new Error('You do not have permission to review this attempt');
      }

      // Check if attempt is submitted (not in progress)
      if (attempt.status === 'in_progress') {
        throw new Error('This quiz attempt is still in progress and cannot be reviewed yet');
      }

      // Build a lookup of user answers by question_id
      const answersByQuestionId = {};
      for (const answer of attempt.quiz_answers) {
        answersByQuestionId[answer.question_id] = answer;
      }

      // Get ALL questions from the quiz
      const reviewQuestions = (attempt.quizzes.questions || [])
        .sort((a, b) => a.order_number - b.order_number);

      // Format answers for ALL questions (answered + unanswered)
      const formattedAnswers = reviewQuestions.map(question => {
        const answer = answersByQuestionId[question.id];
        const correctOption = question.question_options.find(opt => opt.is_correct);

        let yourAnswer = '';
        let correctAnswer = '';
        let isCorrect = false;
        let pointsEarned = 0;

        if (answer) {
          const userOption = question.question_options.find(opt => opt.id === answer.option_id);
          isCorrect = answer.is_correct;
          pointsEarned = answer.points_earned || 0;

          if (question.question_type === 'mcq' || question.question_type === 'true_false') {
            yourAnswer = userOption ? userOption.option_text : answer.answer_text || 'No answer selected';
            correctAnswer = correctOption ? correctOption.option_text : 'No correct answer specified';
          } else if (question.question_type === 'short_answer') {
            yourAnswer = answer.answer_text || 'No answer provided';
            correctAnswer = 'Grading pending for short answer';
          }
        } else {
          yourAnswer = 'Not answered';
          if (question.question_type === 'mcq' || question.question_type === 'true_false') {
            correctAnswer = correctOption ? correctOption.option_text : 'No correct answer specified';
          } else if (question.question_type === 'short_answer') {
            correctAnswer = 'Grading pending for short answer';
          }
        }

        return {
          questionId: question.id,
          question: question.question_text,
          yourAnswer,
          correctAnswer,
          isCorrect,
          questionType: question.question_type,
          explanation: question.explanation,
          points: question.points,
          pointsEarned,
          options: question.question_options
            .sort((a, b) => a.order_number - b.order_number)
            .map(opt => ({
              id: opt.id,
              text: opt.option_text,
              isCorrect: opt.is_correct
            }))
        };
      });

      // Calculate statistics using ALL questions
      const totalQuestions = reviewQuestions.length;
      const correctCount = formattedAnswers.filter(a => a.isCorrect === true).length;
      const unansweredCount = formattedAnswers.filter(a => a.yourAnswer === 'Not answered').length;
      const wrongCount = totalQuestions - correctCount - unansweredCount;
      const scorePercent = attempt.score ? parseFloat(attempt.score) : 0;

      return {
        examInfo: {
          title: attempt.quizzes.title,
          subject: attempt.quizzes.subject,
          date: attempt.created_at,
          score: Math.round(scorePercent),
          status: attempt.status,
          passed: attempt.passed,
          totalPoints: attempt.total_points,
          pointsEarned: attempt.points_earned,
          timeTaken: attempt.time_spent_seconds || 0
        },
        statistics: {
          totalQuestions,
          correctCount,
          wrongCount,
          unansweredCount,
          scorePercent: Math.round(scorePercent),
          timeSpent: attempt.time_spent_seconds || 0
        },
        answers: formattedAnswers
      };
    } catch (error) {
      logger.error('Get exam review error:', error);
      throw error;
    }
  }
}

module.exports = new QuizService();
