package com.talkin.moments;

import com.talkin.media.MediaStore;
import jakarta.persistence.EntityManager;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/** Removes everything a purged account wrote in Moments: posts, comments, likes, reports and photo files. */
@Service
public class MomentCleanup {

    private static final Logger log = LoggerFactory.getLogger(MomentCleanup.class);

    private final EntityManager em;
    private final MediaStore store;

    public MomentCleanup(EntityManager em, MediaStore store) {
        this.em = em;
        this.store = store;
    }

    @Transactional
    public void purgeUser(Long userId) {
        List<Long> myMoments = em.createQuery("select m.id from Moment m where m.authorId = :u", Long.class)
                .setParameter("u", userId).getResultList();
        List<Long> myComments = em.createQuery("select c.id from MomentComment c where c.authorId = :u", Long.class)
                .setParameter("u", userId).getResultList();
        if (!myMoments.isEmpty()) {
            List<Long> theirComments = em.createQuery("select c.id from MomentComment c where c.momentId in :m", Long.class)
                    .setParameter("m", myMoments).getResultList();
            deleteItems(MomentService.COMMENT, theirComments);
            em.createQuery("delete from MomentComment c where c.momentId in :m").setParameter("m", myMoments).executeUpdate();
            deleteItems(MomentService.MOMENT, myMoments);
            em.createQuery("delete from Moment m where m.id in :m").setParameter("m", myMoments).executeUpdate();
        }
        if (!myComments.isEmpty()) {
            deleteItems(MomentService.COMMENT, myComments);
            em.createQuery("update MomentComment c set c.replyToId = null where c.replyToId in :c")
                    .setParameter("c", myComments).executeUpdate();
            em.createQuery("delete from MomentComment c where c.id in :c").setParameter("c", myComments).executeUpdate();
        }
        em.createQuery("delete from ItemLike l where l.userId = :u").setParameter("u", userId).executeUpdate();
        em.createQuery("delete from ItemReport r where r.reporterId = :u").setParameter("u", userId).executeUpdate();

        List<String> photos = em.createQuery("select m.id from Media m where m.ownerId = :u", String.class)
                .setParameter("u", userId).getResultList();
        em.createQuery("delete from Media m where m.ownerId = :u").setParameter("u", userId).executeUpdate();
        for (String id : photos) {
            try {
                store.delete(id);
            } catch (Exception e) {
                log.warn("could not delete photo file {}", id, e);
            }
        }
    }

    private void deleteItems(String kind, List<Long> ids) {
        if (ids.isEmpty()) return;
        em.createQuery("delete from ItemLike l where l.kind = :k and l.itemId in :i")
                .setParameter("k", kind).setParameter("i", ids).executeUpdate();
        em.createQuery("delete from ItemReport r where r.kind = :k and r.itemId in :i")
                .setParameter("k", kind).setParameter("i", ids).executeUpdate();
    }
}
